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

from . import film, graphs, look, sheet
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


@routes.post("/anystudio/picture/{id}")
@api
async def picture(request):
    project, b = request.match_info["id"], await request.json()
    model = b.get("model") or "qwen"
    if model not in graphs.PICTURE:
        raise Refused("This picture model is not known")
    graph = graphs.picture(str(b["prompt"]), await asyncio.to_thread(references, project, b["images"]), int(b["width"]), int(b["height"]), int(b["seed"]),
                           f"storyboard/{project}/{stamp()}-picture", model)
    return web.json_response(graph)


@routes.post("/anystudio/clip/{id}")
@api
async def clip(request):
    project, b = request.match_info["id"], await request.json()
    keys, videos, pins = b["keyframes"], b.get("videos", []), b.get("pins", [])
    names = loadable(project, [k["image"] for k in keys])
    graph = graphs.clip(str(b["prompt"]), [(n, float(k["at"])) for n, k in zip(names, keys)], await asyncio.to_thread(references, project, b["refs"]),
                        loadable(project, b["sounds"]), float(b["seconds"]), int(b["width"]), int(b["height"]), int(b["seed"]),
                        f"storyboard/{project}/{stamp()}-clip", videos=[(n, float(v["seconds"])) for n, v in zip(loadable(project, [v["file"] for v in videos]), videos)],
                        pins=[(n, float(p["at"])) for n, p in zip(loadable(project, [p["file"] for p in pins]), pins)])
    return web.json_response(graph)


@routes.post("/anystudio/extract/{id}")
@api
async def extract(request):
    project, b = request.match_info["id"], await request.json()
    known = [(str(k["name"]), str(k["type"])) for k in b["known"]][:6]
    return web.json_response(graphs.extract(look.question(known), loadable(project, [b["image"], *(k["image"] for k in b["known"][:6])])))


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
        return {"ui": {"storyboard": [json.dumps({"items": items, "cam": cam, "floor": up is not None, "geo": geo})]}}


NODE_CLASS_MAPPINGS = {"AnyStudio": AnyStudio, "AnyStudioBoxes": AnyStudioBoxes, "AnyStudioFound": AnyStudioFound}
NODE_DISPLAY_NAME_MAPPINGS = {"AnyStudio": "AnyStudio", "AnyStudioBoxes": "AnyStudio people boxes", "AnyStudioFound": "AnyStudio found items"}
