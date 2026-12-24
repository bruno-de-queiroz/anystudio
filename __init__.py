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

from . import clips, faces, film, graphs, look, parts, paste, pipeline, sheet, skeleton, track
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


def installed():
    """The names of all model and LoRA files that are there."""
    return {f for folder in ("diffusion_models", "loras", "text_encoders", "vae", "model_patches", "detection") for f in folder_paths.get_filename_list(folder)}


@routes.get("/anystudio/models")
@api
async def models(request):
    from nodes import NODE_CLASS_MAPPINGS as known
    return web.json_response([{**m, **pipeline.capabilities(m["id"])} for m in graphs.picture_models(folder_paths.get_filename_list, known)])


@routes.get("/anystudio/loras")
@api
async def loras(request):
    """The LoRA files of this computer, and what each picture model comes with."""
    have = installed()
    return web.json_response({"files": sorted(folder_paths.get_filename_list("loras")), "models": {m: pipeline.loras(m, have) for m in pipeline.PAINTERS}})


async def sharp(graph, b, project):
    """The small faces of the clip are painted again when the app asks for it and the models are there."""
    who = [(str(w["name"]), str(w["what"]), w["image"]) for w in b.get("faces", [])][:pipeline.FACES]
    if not who or not all(graphs.MODELS[m] in installed() for m in graphs.CLIP_FACES):
        return graph
    pictures = await asyncio.to_thread(references, project, [i for _, _, i in who])
    return graphs.clip_faces(graph, [(n, what, i) for (n, what, _), i in zip(who, pictures)], faces.question([(n, what) for n, what, _ in who]), float(b["seconds"]), int(b["seed"]))


@routes.post("/anystudio/picture/{id}")
@api
async def picture(request):
    """Every picture: the knobs of the AnyStudio Picture node, with files of the film where the node has inputs for pictures.
    poses: a file with drawn skeletons, or the joints of everybody (see skeleton.py), which H3 gets as a moving pose.
    words: true gives only the text that paints, for the app to show."""
    project, b = request.match_info["id"], await request.json()
    model = b.get("model") or "qwen"
    if model not in pipeline.PAINTERS:
        raise Refused("This picture model is not known")
    given = b.get("loras") or ""
    knobs = {"model": model, "prompt": str(b.get("prompt") or ""), "layout": b.get("layout") or "single", "loras": given if isinstance(given, str) else json.dumps(given)}
    try:
        pipeline.read_loras(knobs["loras"])
        if b.get("words"):
            return web.json_response({"words": pipeline.words(**knobs, view=bool(b.get("view")), have=installed())})
    except ValueError as e:
        raise Refused(str(e)) from None
    knobs.update(width=int(b["width"]), height=int(b["height"]), seed=int(b["seed"]), control=float(b.get("control", 1.0)), lifelike=b.get("lifelike") or "off",
                 drawn=bool(b.get("drawn")), drawn_pose=bool(b.get("drawn_pose")))
    if knobs["layout"] not in pipeline.LAYOUTS or knobs["lifelike"] not in pipeline.LIFELIKE:
        raise Refused("This layout or lifelike setting is not known")
    images = await asyncio.to_thread(references, project, b.get("images", []))
    if len(images) > pipeline.REFERENCES:
        raise Refused(f"A picture takes at most {pipeline.REFERENCES} references")
    graph = {}

    def load(name, file):
        graph[name] = graphs.node("LoadImage", image=file)
        knobs[name] = [name, 0]

    for i, file in enumerate(images, 1):
        load(f"image{i}", file)
    for key in ("place", "spots", "view"):
        if b.get(key):
            load(key, loadable(project, [b[key]])[0])
    poses = b.get("poses")
    if isinstance(poses, list):
        try:
            joints = json.dumps(poses)
            skeleton.read(joints)
        except (ValueError, KeyError, TypeError):
            raise Refused("A pose could not be read") from None
        graph["skeleton"] = graphs.node("AnyStudioSkeleton", people=joints, width=knobs["width"], height=knobs["height"])
        knobs["poses"] = ["skeleton", 0]
    elif poses:
        load("poses", loadable(project, [poses])[0])
    who = [(str(w["name"]), str(w["what"]), w["image"]) for w in b.get("faces", [])][:pipeline.FACES]
    for k, file in enumerate(await asyncio.to_thread(references, project, [i for _, _, i in who]), 1):
        load(f"face{k}", file)
    if who:
        knobs["faces"] = json.dumps([{"name": name, "what": what, "face": k} for k, (name, what, _) in enumerate(who, 1)])
    graph["picture"] = graphs.node("AnyStudioPicture", **knobs)
    graph["save"] = graphs.node("SaveImage", images=["picture", 0], filename_prefix=f"storyboard/{project}/{stamp()}-{'room' if b.get('view') else 'picture'}")
    return web.json_response(graph)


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
    return web.json_response(graph if pins else await sharp(graph, b, project))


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


class AnyStudioPicture:
    """Every picture of the app. It builds its own workflow from the model and the knobs, see pipeline.py and docs/PICTURE.md."""
    CATEGORY = "video/AnyStudio"
    DESCRIPTION = "Paints a character, prop, background or frame with a local picture model, from a text and reference pictures."
    FUNCTION = "make"
    RETURN_TYPES = ("IMAGE",)
    RETURN_NAMES = ("picture",)

    @classmethod
    def INPUT_TYPES(cls):
        link = lambda tip="": ("IMAGE", {"rawLink": True, "tooltip": tip})  # a link, not the pixels, goes into the workflow inside
        text = lambda tip: ("STRING", {"default": "", "multiline": True, "tooltip": tip})
        size = lambda n: ("INT", {"default": n, "min": 64, "max": 4096, "step": 16})
        return {
            "required": {"model": (list(pipeline.PAINTERS), {"tooltip": "Qwen Image 2.1, Flux 3 Klein or P-Image"}), "prompt": text("What to paint. <image1> is the first picture."),
                         "width": size(1344), "height": size(768), "seed": ("INT", {"default": 0, "min": 0, "max": 2 ** 64 - 1})},
            "optional": {**{f"image{i}": link("A reference, in the order in which the text names them") for i in range(1, pipeline.REFERENCES + 1)},
                         "poses": link("Drawn skeletons for the model's pose ControlNet"),
                         "control": ("FLOAT", {"default": 1.0, "min": 0.0, "max": 2.0, "step": .05, "tooltip": "Strength of the ControlNet. 1 is the tried setting of the model."}),
                         "loras": text('[{"name": file, "on": true, "strength": 1.0}] in the order in which they are applied. Empty: the usual ones of the model.'),
                         "place": link("The finished place"), "spots": link("White where something new belongs"), "view": link("The place from the wanted camera, with holes"),
                         "layout": (list(pipeline.LAYOUTS), {"tooltip": "How the subject is shown"}),
                         "lifelike": (list(pipeline.LIFELIKE), {"tooltip": "A second pass for real skin, cloth and surfaces"}),
                         "faces": text('[{"name": "Mara", "what": "woman", "face": 1}]: small faces are painted again from the pictures face1 to face6'),
                         **{f"face{i}": link("The face of somebody in faces") for i in range(1, pipeline.FACES + 1)},
                         "drawn": ("BOOLEAN", {"default": False, "tooltip": "The picture is drawn or painted, so lifelike keeps its art style"}),
                         "drawn_pose": ("BOOLEAN", {"default": False, "tooltip": "A reference is a drawn skeleton as big as the picture (Flux 3 Klein)"})},
            "hidden": {"unique_id": "UNIQUE_ID"},
        }

    @classmethod
    def IS_CHANGED(cls, **knobs):
        return json.dumps(sorted(installed()))  # a file that was added or removed changes the workflow inside

    def make(self, unique_id, **knobs):
        link = lambda name: pipeline.Outside(knobs[name]) if knobs.get(name) else None
        for name in ("poses", "place", "spots", "view"):
            knobs[name] = link(name)
        images = [v for v in (link(f"image{i}") for i in range(1, pipeline.REFERENCES + 1)) if v]
        pictures = {i: link(f"face{i}") for i in range(1, pipeline.FACES + 1)}
        rest = {k: v for k, v in knobs.items() if not re.fullmatch(r"(image|face)\d+", k)}
        graph, result = pipeline.expand(*pipeline.build(**rest, images=images, face_images=pictures, have=installed()), f"{unique_id}.")
        return {"result": (result,), "expand": graph}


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


NODE_CLASS_MAPPINGS = {"AnyStudio": AnyStudio, "AnyStudioPicture": AnyStudioPicture, "AnyStudioBoxes": AnyStudioBoxes, "AnyStudioFound": AnyStudioFound,
                       "AnyStudioSaid": AnyStudioSaid, "AnyStudioSkeleton": AnyStudioSkeleton, "AnyStudioHead": AnyStudioHead, "AnyStudioFace": AnyStudioFace,
                       "AnyStudioMoments": AnyStudioMoments, "AnyStudioWay": AnyStudioWay, "AnyStudioFollow": AnyStudioFollow, "AnyStudioFaces": AnyStudioFaces}
for name, part in NODE_CLASS_MAPPINGS.items():
    part.DEV_ONLY = name not in ("AnyStudio", "AnyStudioPicture")  # people see the two nodes that are for them
NODE_DISPLAY_NAME_MAPPINGS = {"AnyStudio": "AnyStudio", "AnyStudioPicture": "AnyStudio Picture", "AnyStudioBoxes": "AnyStudio people boxes",
                              "AnyStudioFound": "AnyStudio found items", "AnyStudioSaid": "AnyStudio answer", "AnyStudioSkeleton": "AnyStudio poses for a ControlNet",
                              "AnyStudioHead": "AnyStudio head of a person", "AnyStudioFace": "AnyStudio put a face back",
                              "AnyStudioMoments": "AnyStudio moments of a clip", "AnyStudioWay": "AnyStudio people in a clip",
                              "AnyStudioFollow": "AnyStudio follow a head", "AnyStudioFaces": "AnyStudio put the faces of a clip back"}
