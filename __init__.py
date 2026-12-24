"""AnyStudio: plan a film frame by frame and render it with local models."""
import asyncio
import json
import logging
import math
import os
import re

import folder_paths
from aiohttp import web
from server import PromptServer

from . import faces, film, graphs, look, paste, sheet, skeleton, track
from .store import IMAGES, SOUNDS, VIDEOS, Refused, Store, slug, stamp

HERE = os.path.dirname(os.path.abspath(__file__))
WEB_DIRECTORY = "./web"
routes = PromptServer.instance.routes
store = Store(os.path.join(folder_paths.get_input_directory(), "storyboard"))
lock = asyncio.Lock()
making = asyncio.Lock()


def api(handler):
    async def run(request):
        try:
            return await handler(request)
        except Refused as e:
            return web.json_response({"error": str(e)}, status=e.status)
        except (KeyError, TypeError, ValueError) as e:
            logging.exception("AnyStudio")
            return web.json_response({"error": f"The request was not complete: {e}"}, status=400)
    return run


def _write(path, data):
    with open(path, "wb") as f:
        f.write(data)


def loadable(project, names):
    """Project files as names that ComfyUI's own Load nodes accept."""
    out = []
    for name in names:
        if not os.path.isfile(store.path(project, name)):
            raise Refused(f"{name} is missing from the project folder")
        out.append(f"storyboard/{project}/{name}")
    return out


def references(project, refs):
    """Reference pictures for a model: a project file, or {"grid": [files]} drawn as one numbered sheet."""
    out = []
    for ref in refs:
        if isinstance(ref, dict):
            files = [store.path(project, name) for name in ref["grid"]][:sheet.CELLS]
            loadable(project, ref["grid"])
            ref = f"grids/{sheet.name(files)}.png"
            full = store.path(project, ref)
            if not os.path.isfile(full):
                sheet.draw(files, full)
        out += loadable(project, [ref])
    return out


@routes.get("/anystudio/app/{path:.*}")
@api
async def app_file(request):
    root = os.path.realpath(os.path.join(HERE, "app"))
    full = os.path.realpath(os.path.join(root, request.match_info["path"] or "index.html"))
    if os.path.commonpath([root, full]) != root or not os.path.isfile(full):
        return web.Response(status=404)
    return web.FileResponse(full, headers={"Cache-Control": "no-cache"})


@routes.get("/anystudio/projects")
@api
async def project_list(request):
    return web.json_response(store.projects())


@routes.post("/anystudio/projects")
@api
async def project_new(request):
    body = await request.json()
    return web.json_response({"id": store.create(body["name"], body.get("data"))})


@routes.get("/anystudio/project/{id}")
@api
async def project_get(request):
    return web.json_response(store.load(request.match_info["id"]))


@routes.put("/anystudio/project/{id}")
@api
async def project_put(request):
    data = await request.json()
    async with lock:
        return web.json_response({"rev": store.save(request.match_info["id"], data)})


def finished():
    return os.path.join(folder_paths.get_output_directory(), "storyboard")


@routes.get("/anystudio/project/{id}/contents")
@api
async def project_contents(request):
    return web.json_response(await asyncio.to_thread(store.contents, request.match_info["id"], finished()))


@routes.delete("/anystudio/project/{id}")
@api
async def project_delete(request):
    async with lock, making:
        await asyncio.to_thread(store.remove, request.match_info["id"], finished())
    return web.json_response({})


@routes.get("/anystudio/file/{id}/{path:.*}")
@api
async def project_file(request):
    full = store.path(request.match_info["id"], request.match_info["path"])
    if not os.path.isfile(full) or os.path.splitext(full)[1].lower() not in IMAGES | SOUNDS | VIDEOS:
        return web.Response(status=404)
    return web.FileResponse(full, headers={"Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff"})


@routes.post("/anystudio/folder/{id}")
@api
async def folder_new(request):
    store.make_folder(request.match_info["id"], (await request.json())["folder"])
    return web.json_response({})


@routes.post("/anystudio/move/{id}")
@api
async def move(request):
    b = await request.json()
    return web.json_response({"file": store.move(request.match_info["id"], b["file"], b["folder"])})


@routes.post("/anystudio/upload/{id}")
@api
async def upload(request):
    """The file is the request body; its name and folder are in the query."""
    project, q = request.match_info["id"], request.query
    if q.get("once"):  # the same camera view is only stored one time
        same = f"camera/{slug(os.path.splitext(q['name'])[0])}.png"
        if os.path.isfile(store.path(project, same)):
            return web.json_response({"file": same})
    full, relative = store.target(project, q["folder"], q["name"], IMAGES | SOUNDS)
    data = await request.read()
    if not data:
        raise Refused("The file is empty")
    if os.path.splitext(full)[1] in IMAGES:
        from io import BytesIO
        from PIL import Image
        try:
            Image.open(BytesIO(data)).verify()
        except Exception:
            raise Refused("This file is not a picture ComfyUI can read") from None
    await asyncio.to_thread(_write, full, data)
    return web.json_response({"file": relative})


@routes.get("/anystudio/models")
@api
async def models(request):
    from nodes import NODE_CLASS_MAPPINGS as known
    return web.json_response(graphs.picture_models(folder_paths.get_filename_list, known))


async def sharp(graph, b, project, clip=False):
    """The small faces of the picture or clip are painted again when the app asks for it and the models are there."""
    who = [(str(w["name"]), str(w["what"]), w["image"]) for w in b.get("faces", [])][:6]
    have = {f for folder in ("diffusion_models", "loras", "text_encoders", "vae", "detection") for f in folder_paths.get_filename_list(folder)}
    if not who or not all(graphs.MODELS[m] in have for m in (graphs.CLIP_FACES if clip else graphs.FACES)):
        return graph
    pictures = await asyncio.to_thread(references, project, [i for _, _, i in who])
    if clip:
        return graphs.clip_faces(graph, [(n, what, i) for (n, what, _), i in zip(who, pictures)], faces.question([(n, what) for n, what, _ in who]), float(b["seconds"]), int(b["seed"]))
    return graphs.faces(graph, [(n, what, i) for (n, what, _), i in zip(who, pictures)], faces.question([(n, what) for n, what, _ in who]), int(b["seed"]))


@routes.post("/anystudio/picture/{id}")
@api
async def picture(request):
    project, b = request.match_info["id"], await request.json()
    model = b.get("model") or "qwen"
    if model not in graphs.PICTURE:
        raise Refused("This picture model is not known")
    from nodes import NODE_CLASS_MAPPINGS as known
    # both need the 8 step LoRA; without it the picture is made the plain way
    fine = graphs.MODELS["picture_fine"] in folder_paths.get_filename_list("loras")
    finish = str(b.get("finish") or "") if fine and any(m["id"] == "qwen" for m in graphs.picture_models(folder_paths.get_filename_list, known)) else ""
    graph = graphs.picture(str(b["prompt"]), await asyncio.to_thread(references, project, b["images"]), int(b["width"]), int(b["height"]), int(b["seed"]),
                           f"storyboard/{project}/{stamp()}-picture", model, fine and bool(b.get("fine")), finish, bool(b.get("pose")))
    return web.json_response(await sharp(graph, b, project))


@routes.post("/anystudio/room/{id}")
@api
async def room(request):
    """The empty place from the camera of a frame: view shows it from there with holes, place is the picture of the background."""
    project, b = request.match_info["id"], await request.json()
    turned = graphs.MODELS["angle"] in folder_paths.get_filename_list("loras")
    return web.json_response(graphs.room(loadable(project, [b["view"], b["place"]]), int(b["width"]), int(b["height"]), int(b["seed"]), f"storyboard/{project}/{stamp()}-room", turned))


@routes.post("/anystudio/people/{id}")
@api
async def people(request):
    """Everybody, painted one after the other into the finished place."""
    project, b = request.match_info["id"], await request.json()
    model = b.get("model") or "qwen"
    if model not in graphs.PICTURE:
        raise Refused("This picture model is not known")
    width, height, groups = int(b["width"]), int(b["height"]), []
    if b.get("guided"):
        w = b["guided"]
        place, poses, spots = (loadable(project, [i])[0] for i in (b["place"], w["poses"], w["spots"]))
        return web.json_response(await sharp(graphs.guided(place, str(w["prompt"]), await asyncio.to_thread(references, project, w["images"]), poses, spots,
                                                           width, height, int(b["seed"]), f"storyboard/{project}/{stamp()}-picture"), b, project))
    if b.get("whole"):
        if model != "pimage":
            raise Refused("Only MiniMax H3 paints everybody at once")
        w = b["whole"]
        layers = {n: loadable(project, [w[n]])[0] for n in ("things", "figure", "after") if w.get(n)}
        if w.get("skeleton"):
            try:
                pose = json.dumps(w["skeleton"])
                skeleton.read(pose)
            except (ValueError, KeyError, TypeError):
                raise Refused("A pose could not be read") from None
            layers.pop("figure", None)
            return web.json_response(await sharp(graphs.posed(loadable(project, [b["place"]])[0], str(w["prompt"]), await asyncio.to_thread(references, project, w["images"]), pose,
                                                  width, height, int(b["seed"]), f"storyboard/{project}/{stamp()}-picture", **layers), b, project))
        return web.json_response(await sharp(graphs.together(loadable(project, [b["place"]])[0], str(w["prompt"]), await asyncio.to_thread(references, project, w["images"]),
                                                 width, height, int(b["seed"]), f"storyboard/{project}/{stamp()}-picture", model, **layers), b, project))
    for p in b["people"]:
        l, t, r, u = (int(v) for v in p["part"])
        if not (0 <= l < r <= width and 0 <= t < u <= height):
            raise Refused("Somebody stands outside the picture")
        groups.append({"prompt": str(p["prompt"]), "images": await asyncio.to_thread(references, project, p["images"]),
                       "figure": loadable(project, [p["figure"]])[0] if p.get("figure") else None, "part": (l, t, r, u),
                       "size": [min(2048, max(256, int(v))) for v in p["size"]], "box": [float(v) for v in p["box"]]})
    if not groups:
        raise Refused("Nobody is in the place")
    return web.json_response(await sharp(graphs.people(loadable(project, [b["place"]])[0], groups, width, height, int(b["seed"]), f"storyboard/{project}/{stamp()}-picture", model,
                                           {"prompt": str(b["blend"]["prompt"]), "images": await asyncio.to_thread(references, project, b["blend"].get("images", []))} if b.get("blend") else None), b, project))


@routes.post("/anystudio/where/{id}")
@api
async def where(request):
    project, b = request.match_info["id"], await request.json()
    who = [(str(n), str(what)) for n, what in b["who"]][:8]
    return web.json_response(graphs.where(look.where(who, str(b["ask"]), [(str(k), str(n)) for k, n in b.get("poses", [])][:40]), loadable(project, [b["image"]])[0], seed=int(b.get("seed") or 0)))


@routes.post("/anystudio/spots/{id}")
@api
async def spots(request):
    project, b = request.match_info["id"], await request.json()
    return web.json_response(graphs.where(look.spots(min(6, max(1, int(b["count"]))), *([int(n) for n in b.get(k, [])][:6] for k in ("behind", "floor"))), *loadable(project, [b["image"], b["marked"]])))


@routes.post("/anystudio/pose/{id}")
@api
async def pose(request):
    b = await request.json()
    text = " ".join(str(b["text"]).split())[:200]
    if not text:
        raise Refused("Describe the pose first")
    return web.json_response(graphs.pose(text, int(b["seed"])))


@routes.post("/anystudio/clip/{id}")
@api
async def clip(request):
    project, b = request.match_info["id"], await request.json()
    keys, videos, pins = b["keyframes"], b.get("videos", []), b.get("pins", [])
    names = loadable(project, [k["image"] for k in keys])
    graph = graphs.clip(str(b["prompt"]), [(n, float(k["at"])) for n, k in zip(names, keys)], await asyncio.to_thread(references, project, b["refs"]),
                        loadable(project, b["sounds"]), float(b["seconds"]), int(b["width"]), int(b["height"]), int(b["seed"]),
                        f"storyboard/{project}/{stamp()}-clip", videos=[(n, float(v["seconds"])) for n, v in zip(loadable(project, [v["file"] for v in videos]), videos)],
                        pins=[(n, float(p["at"])) for n, p in zip(loadable(project, [p["file"] for p in pins]), pins)],
                        fast=bool(b.get("fast")) and graphs.MODELS["h3_refs_fast"] in folder_paths.get_filename_list("loras"))
    # clips laid in from before have their faces already
    return web.json_response(graph if pins else await sharp(graph, b, project, clip=True))


@routes.post("/anystudio/extract/{id}")
@api
async def extract(request):
    project, b = request.match_info["id"], await request.json()
    known = [(str(k["name"]), str(k["type"])) for k in b["known"]][:6]
    return web.json_response(graphs.extract(look.question(known), loadable(project, [b["image"], *(k["image"] for k in b["known"][:6])]), int(b.get("seed") or 0)))


@routes.post("/anystudio/collect/{id}")
@api
async def collect(request):
    """Take the result of a finished prompt into the project."""
    project, b = request.match_info["id"], await request.json()
    history = PromptServer.instance.prompt_queue.get_history(prompt_id=b["prompt"]).get(b["prompt"])
    if not history:
        raise Refused("ComfyUI no longer has this result", 404)
    for out in history["outputs"].values():
        for item in out.get("images", []) + out.get("videos", []):
            if item.get("type") != "output":
                continue
            root = os.path.realpath(folder_paths.get_output_directory())
            source = os.path.realpath(os.path.join(root, item.get("subfolder", ""), item["filename"]))
            if os.path.commonpath([root, source]) != root or not os.path.isfile(source):
                continue
            file = await asyncio.to_thread(store.adopt, project, source, b["folder"], b["name"], IMAGES | VIDEOS)
            return web.json_response({"file": file})
    raise Refused("ComfyUI finished without a file", 404)


@routes.get("/anystudio/clips/{id}")
@api
async def clip_list(request):
    return web.json_response(store.clips(request.match_info["id"]))


@routes.post("/anystudio/clips/{id}/delete")
@api
async def clip_delete(request):
    store.delete_clips(request.match_info["id"], (await request.json())["files"])
    return web.json_response({})


@routes.post("/anystudio/files/{id}/delete")
@api
async def files_delete(request):
    store.delete_files(request.match_info["id"], [str(f) for f in (await request.json())["files"]])
    return web.json_response({})


@routes.post("/anystudio/film/{id}")
@api
async def film_make(request):
    project, b = request.match_info["id"], await request.json()
    clips = [film.Clip(store.path(project, c["file"]), float(c["seconds"]), [float(v) for v in c.get("speed") or []][:2000],
                       (c.get("next") or {}).get("k"), float((c.get("next") or {}).get("len") or 0)) for c in b["clips"]]
    if not clips or any(not os.path.isfile(c.path) for c in clips):
        raise Refused("A rendered clip is missing. Run again to make it.")
    folder = os.path.join(folder_paths.get_output_directory(), "storyboard", project)
    os.makedirs(folder, exist_ok=True)
    name = f"{project}-{stamp()}.mp4"
    async with making:
        seconds = await asyncio.to_thread(film.join, clips, int(b["width"]), int(b["height"]), os.path.join(folder, name))
    return web.json_response({"filename": name, "subfolder": f"storyboard/{project}", "type": "output", "seconds": seconds})


class AnyStudio:
    """The app's node: a button that opens the storyboard. Run gives the film's newest version."""
    CATEGORY = "video/AnyStudio"
    DESCRIPTION = "Open AnyStudio, plan the film, and get its newest rendered version as a video."
    FUNCTION = "newest"
    OUTPUT_NODE = True
    RETURN_TYPES = ("VIDEO",)
    RETURN_NAMES = ("film",)

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"project": ("STRING", {"default": "", "tooltip": "The film's folder name. Opening a film in AnyStudio fills this in."})}}

    @classmethod
    def _files(cls, project):
        store.home(project)
        folder = os.path.join(folder_paths.get_output_directory(), "storyboard", project)
        if not os.path.isdir(folder):
            return []
        # finished films only: <project>-<date>-<time>.mp4, not clips or files still being written
        found = [f for f in os.listdir(folder) if re.fullmatch(re.escape(project) + r"-\d{8}-\d{6}\.mp4", f)]
        return sorted((os.path.join(folder, f) for f in found), key=os.path.getmtime)

    @classmethod
    def IS_CHANGED(cls, project):
        try:
            return json.dumps(cls._files(project)[-1:])
        except Refused:
            return ""

    def newest(self, project):
        if not project:
            raise ValueError("Open AnyStudio and choose a film first.")
        files = self._files(project)
        if not files:
            raise ValueError("This film has no rendered version yet. Open AnyStudio and press Run there.")
        from comfy_api.latest import InputImpl
        shown = {"filename": os.path.basename(files[-1]), "subfolder": f"storyboard/{project}", "type": "output"}
        return {"ui": {"images": [shown], "animated": (True,)}, "result": (InputImpl.VideoFromFile(files[-1]),)}


class AnyStudioBoxes:
    """Used by Extract: the people in the vision model's answer, as boxes for the pose model."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "boxes"
    RETURN_TYPES = ("BOUNDING_BOX",)

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"image": ("IMAGE",), "answer": ("STRING", {"forceInput": True})}}

    def boxes(self, image, answer):
        # one list for the one frame, so an empty list means nobody and not "use the whole picture"
        return ([look.boxes(look.read(answer), image.shape[2], image.shape[1])],)


class AnyStudioFound:
    """Used by Extract: everything that was found, in the storyboard's own terms."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "found"
    OUTPUT_NODE = True
    RETURN_TYPES = ()

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"answer": ("STRING", {"forceInput": True}), "pose": ("MHR_POSE_DATA",), "space": ("MOGE_GEOMETRY",)}}

    def found(self, answer, pose, space):
        items = look.read(answer)
        people = [p["pred_keypoints_3d"][look.JOINTS] + p["pred_cam_t"].reshape(1, 3) for p in pose["frames"][0]]
        fov_x = math.degrees(2 * math.atan(.5 / float(space["intrinsics"].reshape(-1, 3, 3)[0, 0, 0])))
        up = look.floor_up(space["normal"][0].cpu().numpy()) if "normal" in space else None
        # the biggest person is the centre of the set
        who = [i for i, x in enumerate(items) if x["t"] == "Character"][:len(people)]
        order = sorted(range(len(who)), key=lambda k: -items[who[k]]["b"][2] * items[who[k]]["b"][3])
        people = [people[k] for k in order]
        image, points = space["image"][0].cpu().numpy(), space["points"][0].cpu().numpy()
        focal = .5 * image.shape[1] / math.tan(math.radians(fov_x) / 2)
        points = points * look.match_scale(points, people, focal)
        cam, figures, place = look.camera(people, up, fov_x, image.shape[1] / image.shape[0], points)
        geo = look.scene(points, image, people, focal, place, look.fixed(answer)) if place else None
        for k, figure in zip(order, figures):
            items[who[k]]["fig"] = figure
        return {"ui": {"storyboard": [json.dumps({"items": items, "cam": cam, "floor": up is not None, "geo": geo, "shape": look.shape(points, place) if place else None})]}}


class AnyStudioSaid:
    """The answer of the vision model, for the app."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "said"
    OUTPUT_NODE = True
    RETURN_TYPES = ()

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"answer": ("STRING", {"forceInput": True})}}

    def said(self, answer):
        return {"ui": {"storyboard": [answer]}}


PART = {k: ("INT", {"default": 0, "min": 0, "max": 16384}) for k in ("left", "top", "right", "bottom")}


class AnyStudioPart:
    """A part of a picture, made big enough to paint somebody into it."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "part"
    RETURN_TYPES = ("IMAGE",)

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"image": ("IMAGE",), **PART, "width": ("INT", {"default": 1024, "min": 64, "max": 4096}), "height": ("INT", {"default": 1024, "min": 64, "max": 4096})},
                "optional": {"figure": ("IMAGE",), "around": ("MASK", {"tooltip": "What of the figure is empty"})}}

    def part(self, image, left, top, right, bottom, width, height, figure=None, around=None):
        out = paste.picture(image).crop((left, top, right, bottom)).resize((width, height), paste.Image.LANCZOS)
        return (paste.tensor(out if figure is None else paste.over(out, paste.picture(figure), around)),)


class AnyStudioPaste:
    """Puts what was painted into a part back into the whole picture. Everything else stays as it was.
    When the grey figure still stands in what was painted, the next try is made; otherwise it never runs."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "put"
    RETURN_TYPES = ("IMAGE",)
    TRIES = ("painted", "again", "again2")

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"image": ("IMAGE",), "painted": ("IMAGE",), **PART, "box": ("STRING", {"default": "0,0,1,1"})},
                "optional": {"figure": ("IMAGE",), "around": ("MASK", {"tooltip": "What of the figure is empty"}),
                             "again": ("IMAGE", {"lazy": True}), "again2": ("IMAGE", {"lazy": True})}}

    @staticmethod
    def _best(image, tries, part, figure, around):
        """The try with the least of the figure in it, and how much that is."""
        whole, rest = paste.picture(image), []
        for t in tries:
            rest.append((paste.left_over(whole, paste.picture(t), part, paste.picture(figure), around), len(rest)))
            if rest[-1][0] < .03:
                break
        return min(rest)

    def check_lazy_status(self, image, painted, left, top, right, bottom, box, figure=None, around=None, **more):
        tries = [painted] + [more[n] for n in self.TRIES[1:] if more.get(n) is not None]
        waiting = [n for n in self.TRIES[1:] if n in more and more[n] is None]
        if figure is None or not waiting or self._best(image, tries[-1:], (left, top, right, bottom), figure, around)[0] < .03:
            return []
        return waiting[:1]

    def put(self, image, painted, left, top, right, bottom, box, figure=None, around=None, again=None, again2=None):
        part, tries = (left, top, right, bottom), [t for t in (painted, again, again2) if t is not None]
        k = self._best(image, tries, part, figure, around)[1] if len(tries) > 1 else 0
        return (paste.tensor(paste.paste(paste.picture(image), paste.picture(tries[k]), part, [float(v) for v in box.split(",")])),)


class AnyStudioBest(AnyStudioPaste):
    """Of a few tries at the whole picture, the first one in which no grey figure is left. The next try is made only when it is needed."""
    FUNCTION = "best"

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"image": ("IMAGE",), "painted": ("IMAGE",), "figure": ("IMAGE",), "around": ("MASK", {"tooltip": "What of the figure is empty"})},
                "optional": {"again": ("IMAGE", {"lazy": True}), "again2": ("IMAGE", {"lazy": True})}}

    def check_lazy_status(self, image, painted, figure, around, **more):
        return super().check_lazy_status(image, painted, 0, 0, image.shape[2], image.shape[1], "", figure, around, **more)

    def best(self, image, painted, figure, around, again=None, again2=None):
        tries = [t for t in (painted, again, again2) if t is not None]
        return (tries[self._best(image, tries, (0, 0, image.shape[2], image.shape[1]), figure, around)[1] if len(tries) > 1 else 0],)


class AnyStudioSettle:
    """Takes people and their shadows from a picture that was painted anew as a whole, and leaves the place as it was."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "settle"
    RETURN_TYPES = ("IMAGE",)

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"image": ("IMAGE",), "painted": ("IMAGE",), "boxes": ("STRING", {"default": "0,0,1,1", "tooltip": "About where each person is: left, top, right, bottom from 0 to 1, with ; between people"})}}

    def settle(self, image, painted, boxes):
        return (paste.tensor(paste.settle(paste.picture(image), paste.picture(painted), [[float(v) for v in b.split(",")] for b in boxes.split(";")])),)


class AnyStudioHead:
    """The head of one person, big enough to paint the face again."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "cut"
    RETURN_TYPES = ("IMAGE", "STRING")
    RETURN_NAMES = ("part", "spot")

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"image": ("IMAGE",), "answer": ("STRING", {"forceInput": True}), "pose": ("MHR_POSE_DATA",), "name": ("STRING", {"default": ""})}}

    def cut(self, image, answer, pose, name):
        whole = paste.picture(image)
        person = faces.find(name, look.read(answer), pose["frames"][0], *whole.size)
        spot = person and faces.head(person, *whole.size)
        return (paste.tensor(whole.crop(spot["part"] if spot else (0, 0, 64, 64)).resize((1024, 1024), paste.Image.LANCZOS)), json.dumps(spot))


class AnyStudioFace:
    """Puts a face that was painted again back into the picture. When there was nothing to paint, painting never runs."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "put"
    RETURN_TYPES = ("IMAGE",)

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"image": ("IMAGE",), "spot": ("STRING", {"forceInput": True})}, "optional": {"painted": ("IMAGE", {"lazy": True})}}

    def check_lazy_status(self, image, spot, painted=None):
        return ["painted"] if painted is None and json.loads(spot) else []

    def put(self, image, spot, painted=None):
        spot = json.loads(spot)
        return (paste.tensor(faces.put(paste.picture(image), paste.picture(painted), spot)) if spot and painted is not None else image,)


def squares(images):
    """Gives parts of single frames, because a whole clip as pictures takes gigabytes."""
    return lambda k, l, t, s: paste.frames(images[k, t:t + s, l:l + s])


class AnyStudioMoments:
    """The frames of a clip in which the people are named, and its cuts."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "pick"
    RETURN_TYPES = ("IMAGE", "STRING")
    RETURN_NAMES = ("frames", "seen")

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"images": ("IMAGE",), "count": ("INT", {"default": 4, "min": 1, "max": graphs.MOMENTS})}}

    def pick(self, images, count):
        h, w = (max(1, n // 24) for n in images.shape[1:3])
        seen = track.moments((images[:, ::h, ::w, :3].mean(-1) * 255).cpu().numpy(), count)
        return (images[seen["at"]], json.dumps(seen))


class AnyStudioWay:
    """Where everybody is in every third frame, from the moments in which they were named."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "way"
    RETURN_TYPES = ("IMAGE", "BOUNDING_BOX", "STRING")
    RETURN_NAMES = ("frames", "boxes", "found")

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"images": ("IMAGE",), "seen": ("STRING", {"forceInput": True}), "names": ("STRING", {"default": "[]"})},
                "optional": {f"answer{i}": ("STRING", {"forceInput": True}) for i in range(graphs.MOMENTS)}}

    def way(self, images, seen, names, **answers):
        found = track.boxes(json.loads(seen), [look.read(answers[f"answer{i}"]) for i in range(len(answers))], json.loads(names))
        h, w = images.shape[1:3]
        return (images[::track.STEP], [look.boxes([{"t": "Character", "b": b} for b in now.values()], w, h) for now in found], json.dumps(found))


class AnyStudioFollow:
    """A square that follows the head of one person through the clip."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "follow"
    RETURN_TYPES = ("IMAGE", "STRING")
    RETURN_NAMES = ("part", "way")

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"images": ("IMAGE",), "seen": ("STRING", {"forceInput": True}), "found": ("STRING", {"forceInput": True}), "pose": ("MHR_POSE_DATA",), "name": ("STRING", {"default": ""})}}

    def follow(self, images, seen, found, pose, name):
        way = track.follow(name, json.loads(found), pose["frames"], json.loads(seen), images.shape[2], images.shape[1])
        return (paste.clip(track.cut(squares(images), way)) if way else images[:1], json.dumps(way))


class AnyStudioFaces:
    """Puts the faces of a clip that were painted again back. When there was nothing to paint, painting never runs."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "put"
    RETURN_TYPES = ("IMAGE",)

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"images": ("IMAGE",), "way": ("STRING", {"forceInput": True})}, "optional": {"painted": ("IMAGE", {"lazy": True})}}

    def check_lazy_status(self, images, way, painted=None):
        return ["painted"] if painted is None and json.loads(way) else []

    def put(self, images, way, painted=None):
        way = json.loads(way)
        if not way or painted is None:
            return (images,)
        out = images.clone()
        for k, im in track.back(squares(images), paste.frames(painted), way, (images.shape[2], images.shape[1])).items():
            l, t, s = (int(v) for v in way[k][:3])
            out[k, t:t + s, l:l + s, :3] = paste.clip(im)
        return (out,)


class AnyStudioSkeleton:
    """The poses of everybody as a pose video for a ControlNet."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "draw"
    RETURN_TYPES = ("IMAGE",)

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"people": ("STRING", {"default": "[]", "tooltip": "Points in the picture, as AnyStudio writes them"}),
                             "width": ("INT", {"default": 1344, "min": 64, "max": 4096}), "height": ("INT", {"default": 768, "min": 64, "max": 4096})}}

    def draw(self, people, width, height):
        import torch
        return (torch.from_numpy(skeleton.film(people, width, height)),)


NODE_CLASS_MAPPINGS = {"AnyStudio": AnyStudio, "AnyStudioBoxes": AnyStudioBoxes, "AnyStudioFound": AnyStudioFound, "AnyStudioSaid": AnyStudioSaid,
                       "AnyStudioPart": AnyStudioPart, "AnyStudioPaste": AnyStudioPaste, "AnyStudioBest": AnyStudioBest, "AnyStudioSettle": AnyStudioSettle, "AnyStudioSkeleton": AnyStudioSkeleton,
                       "AnyStudioHead": AnyStudioHead, "AnyStudioFace": AnyStudioFace,
                       "AnyStudioMoments": AnyStudioMoments, "AnyStudioWay": AnyStudioWay, "AnyStudioFollow": AnyStudioFollow, "AnyStudioFaces": AnyStudioFaces}
NODE_DISPLAY_NAME_MAPPINGS = {"AnyStudio": "AnyStudio", "AnyStudioBoxes": "AnyStudio people boxes", "AnyStudioFound": "AnyStudio found items",
                              "AnyStudioSaid": "AnyStudio answer", "AnyStudioPart": "AnyStudio part of a picture", "AnyStudioPaste": "AnyStudio put back", "AnyStudioBest": "AnyStudio best try", "AnyStudioSettle": "AnyStudio people in the light of the place",
                              "AnyStudioSkeleton": "AnyStudio poses for a ControlNet",
                              "AnyStudioHead": "AnyStudio head of a person", "AnyStudioFace": "AnyStudio put a face back",
                              "AnyStudioMoments": "AnyStudio moments of a clip", "AnyStudioWay": "AnyStudio people in a clip",
                              "AnyStudioFollow": "AnyStudio follow a head", "AnyStudioFaces": "AnyStudio put the faces of a clip back"}
