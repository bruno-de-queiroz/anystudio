"""AnyStudio: plan a film frame by frame and render it with local models."""
import asyncio
import base64
import io
import json
import logging
import math
import os
import re

import folder_paths
import numpy as np
from aiohttp import web
from comfy_execution.progress import get_progress_state
from PIL import Image
from server import PromptServer

from . import anyroom, body, clips, corners, faces, film, graphs, inside, look, parts, paste, pipeline, plan, seat, sheet, sides, solid, sphere, track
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


def _read(path):
    with open(path, "rb") as f:
        return f.read()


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
    project = request.match_info["id"]
    async with lock:
        rev = store.save(project, data)
    PromptServer.instance.send_sync("anystudio.saved", {"film": project, "rev": rev})
    return web.json_response({"rev": rev})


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
    data = await request.read()
    if q.get("once"):  # the same camera view is only stored one time
        same = f"camera/{slug(os.path.splitext(q['name'])[0])}.png"
        if os.path.isfile(store.path(project, same)) and await asyncio.to_thread(_read, store.path(project, same)) == data:
            return web.json_response({"file": same})
    full, relative = store.target(project, q["folder"], q["name"], IMAGES | SOUNDS)
    if not data:
        raise Refused("The file is empty")
    if os.path.splitext(full)[1] in IMAGES:
        from io import BytesIO
        try:
            Image.open(BytesIO(data)).verify()
        except Exception:
            raise Refused("This file is not a picture ComfyUI can read") from None
    await asyncio.to_thread(_write, full, data)
    return web.json_response({"file": relative})


def installed():
    """The names of all model and LoRA files that are there."""
    return {f for folder in ("diffusion_models", "checkpoints", "loras", "text_encoders", "vae", "model_patches", "detection") for f in folder_paths.get_filename_list(folder)}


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


@routes.post("/anystudio/picture/{id}")
@api
async def picture(request):
    """Every picture: the knobs of the AnyStudio Picture node, with files of the film where the node has inputs for pictures.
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
            return web.json_response({"words": pipeline.words(model, knobs["prompt"], knobs["layout"], bool(b.get("view")))})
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
    for key in ("poses", "depth", "room", "place", "spots", "view", "front", "front_spots"):
        if b.get(key):
            load(key, loadable(project, [b[key]])[0])
    who = [(str(w["name"]), str(w["what"]), w["image"]) for w in b.get("faces", [])][:pipeline.FACES]
    for k, file in enumerate(await asyncio.to_thread(references, project, [i for _, _, i in who]), 1):
        load(f"face{k}", file)
    if who:
        knobs["faces"] = json.dumps([{"name": name, "what": what, "face": k} for k, (name, what, _) in enumerate(who, 1)])
    crowd = b.get("people") or []
    if b.get("late_words"):
        knobs["late_words"] = str(b["late_words"])
    if b.get("front"):
        knobs["front_words"] = str(b["front_words"])
    for k, one in enumerate(crowd, 1):
        for key in ("look", "lines", "body"):
            if one.get(key):
                load(f"{key}{k}", loadable(project, [one[key]])[0])
    if crowd:
        knobs["people"] = json.dumps([{key: one[key] for key in ("at", "words", "without", "strength") if key in one} for one in crowd])
        try:
            parts.read_people(knobs["people"])
        except ValueError as e:
            raise Refused(str(e)) from None
    if b.get("surfaces") and graphs.MODELS["picture_clip"] in installed():  # outside the node, where ComfyUI keeps the answer for the next frame of the same room
        indoors = "{made: walls" in knobs["prompt"]
        graph["flat"] = graphs.node("LoadImage", image=loadable(project, [b["surfaces"]])[0])
        graph["reader"] = graphs.node("CLIPLoader", clip_name=graphs.MODELS["picture_clip"], type="qwen_image", device="default")
        graph["made"] = graphs.think(graphs.MATERIALS if indoors else graphs.GROUND, 120)
        graph["made"]["inputs"].update({"clip": ["reader", 0], "images.image1": ["flat", 0], "images.image2": [f"image{len(images)}", 0]})
        knobs["made"] = ["made", 0]
        if "{things" in knobs["prompt"]:
            graph["things"] = graphs.think(graphs.STANDING if indoors else graphs.OUTSIDE, 120)
            graph["things"]["inputs"].update({"clip": ["reader", 0], "images.image1": ["image1", 0]})
            knobs["things"] = ["things", 0]
    graph["picture"] = graphs.node("AnyStudioPicture", **knobs)
    if model in ("qwen", "h3image"):
        graph |= pipeline.loaders(model)
    graph["save"] = graphs.node("SaveImage", images=["picture", 0], filename_prefix=f"storyboard/{project}/{stamp()}-{'room' if b.get('view') else 'picture'}")
    return web.json_response(graph)


@routes.post("/anystudio/sharp/{id}")
@api
async def sharp(request):
    """The picture of a place again, larger, with the things in these boxes painted close up."""
    project, b = request.match_info["id"], await request.json()
    file = loadable(project, [b["image"]])[0]
    with Image.open(store.path(project, b["image"])) as im:
        width, height = im.size
    graph, end = pipeline.sharp(file, [[float(v) for v in box] for box in b["things"]], width, height, int(b["seed"]))
    graph["save"] = graphs.node("SaveImage", images=end, filename_prefix=f"storyboard/{project}/{stamp()}-sharp")
    return web.json_response(parts.timed(graph))


@routes.post("/anystudio/pose/{id}")
@api
async def pose(request):
    b = await request.json()
    text = " ".join(str(b["text"]).split())[:200]
    if not text:
        raise Refused("Describe the pose first")
    return web.json_response(parts.timed(graphs.pose(text, int(b["seed"]))))


@routes.post("/anystudio/clip/{id}")
@api
async def clip(request):
    """Every clip: the knobs of the AnyStudio Clip node, with files of the film where the node has inputs for pictures, sounds and clips.
    fast: a draft. Previews (pins) have their faces already, so they get none. The request is as the app has always sent it."""
    project, b = request.match_info["id"], await request.json()
    keys, videos, pins = b["keyframes"], b.get("videos", [])[:clips.VIDEOS], b.get("pins", [])[:clips.PARTS]
    if len(keys) > clips.KEYS:
        raise Refused(f"A clip takes at most {clips.KEYS} pictures in it")
    given = b.get("loras") or ""
    knobs = {"model": "h3", "prompt": str(b["prompt"]), "seconds": float(b["seconds"]), "width": int(b["width"]), "height": int(b["height"]), "seed": int(b["seed"]),
             "quality": "draft" if b.get("fast") else "final", "loras": given if isinstance(given, str) else json.dumps(given)}
    try:
        parts.read_loras(knobs["loras"])
    except ValueError as e:
        raise Refused(str(e)) from None
    graph = {}

    def load(name, kind, field, file):
        graph[name] = graphs.node(kind, **{field: file})
        knobs[name] = [name, 0]

    for i, file in enumerate(loadable(project, [k["image"] for k in keys]), 1):
        load(f"key{i}", "LoadImage", "image", file)
    knobs["keyframes"] = json.dumps([{"key": i, "at": float(k["at"])} for i, k in enumerate(keys, 1)])
    for i, file in enumerate(await asyncio.to_thread(references, project, b["refs"][:clips.IMAGES]), 1):
        load(f"image{i}", "LoadImage", "image", file)
    for i, file in enumerate(loadable(project, b["sounds"][:clips.SOUNDS]), 1):
        load(f"sound{i}", "LoadAudio", "audio", file)
    for i, v in enumerate(videos, 1):
        load(f"video{i}", "LoadVideo", "file", loadable(project, [v["file"]])[0])
    knobs["videos"] = json.dumps([{"video": i, "seconds": float(v["seconds"])} for i, v in enumerate(videos, 1)])
    for i, p in enumerate(pins, 1):
        load(f"part{i}", "LoadVideo", "file", loadable(project, [p["file"]])[0])
    knobs["parts"] = json.dumps([{"part": i, "at": float(p["at"])} for i, p in enumerate(pins, 1)])
    # clips laid in from before have their faces already
    who = [] if pins else [(str(w["name"]), str(w["what"]), w["image"]) for w in b.get("faces", [])][:parts.FACES]
    if who and all(parts.MODELS[m] in installed() for m in clips.CLIP_FACES):
        for k, file in enumerate(await asyncio.to_thread(references, project, [i for _, _, i in who]), 1):
            load(f"face{k}", "LoadImage", "image", file)
        knobs["faces"] = json.dumps([{"name": name, "what": what, "face": k} for k, (name, what, _) in enumerate(who, 1)])
    graph["clip"] = graphs.node("AnyStudioClip", **knobs)
    graph["save"] = graphs.node("SaveVideo", video=["clip", 0], filename_prefix=f"storyboard/{project}/{stamp()}-clip", format="mp4", codec="h264")
    return web.json_response(graph)


KNOWN = 8  # pictures that the vision model compares a frame with


@routes.post("/anystudio/extract/{id}")
@api
async def extract(request):
    project, b = request.match_info["id"], await request.json()
    known = [(str(k["name"]), str(k["type"])) for k in b["known"]][:KNOWN]
    people = [(str(n), str(what)) for n, what in b.get("people", [])][:6]
    room = b.get("room")
    return web.json_response(parts.timed(graphs.extract(look.WORN if b.get("props") == "worn" else look.PROPS if b.get("props") else look.question(known, people), loadable(project, [b["image"], *(k["image"] for k in b["known"][:KNOWN])]), int(b.get("seed") or 0),
                                             room and (*loadable(project, [room["i"], room["shape"]]), room["cam"]), bool(b.get("names")),
                                             bool(b.get("empty")), bool(b.get("empty")) and all(graphs.MODELS[m] in installed() for m in ("picture", "picture_vae")))))


@routes.post("/anystudio/body/{id}")
@api
async def measure(request):
    return web.json_response(parts.timed(graphs.body(loadable(request.match_info["id"], [(await request.json())["image"]])[0])))


@routes.post("/anystudio/solid/{id}")
@api
async def solid_of(request):
    return web.json_response(parts.timed(graphs.solid(loadable(request.match_info["id"], [(await request.json())["image"]])[0])))


@routes.post("/anystudio/outlines/{id}")
@api
async def outlines(request):
    """Which spots of the photo of a room show which of its props."""
    b = await request.json()
    if (file := graphs.MODELS["outlines"]) not in installed():
        raise Refused(f"The outlines of props need {file}. Put it in ComfyUI/models/checkpoints.")
    return web.json_response(parts.timed(graphs.outlines(loadable(request.match_info["id"], [b["image"]])[0], [{"name": str(p["name"]), "box": p["box"]} for p in b["props"]])))


def _seated(project, room, props, outlines):
    read = lambda name: Image.open(io.BytesIO(_read(store.path(project, name))))
    things = {k: (p["solid"], inside.surface(read(p["solid"]["shape"])), read(p["solid"]["look"]).convert("RGBA"), p["box"], float(p.get("y") or 0)) for k, p in props.items()}
    labels = np.asarray(Image.open(io.BytesIO(base64.b64decode(outlines))).convert("L")) if outlines else None
    return seat.places(inside.surface(read(room["shape"])), read(room["image"]), read(room["empty"]), room["cam"], room["box"], things, labels)


@routes.post("/anystudio/seat/{id}")
@api
async def seated(request):
    """Where the props of a room stand in its photo, from their shapes and the same picture without them."""
    project, b = request.match_info["id"], await request.json()
    loadable(project, [b["room"][k] for k in ("shape", "image", "empty")] + [p["solid"][k] for p in b["props"].values() for k in ("shape", "look")])
    return web.json_response(await asyncio.to_thread(_seated, project, b["room"], b["props"], b.get("outlines")))


@routes.post("/anystudio/depth/{id}")
@api
async def depth(request):
    b = await request.json()
    return web.json_response(parts.timed(graphs.depth(loadable(request.match_info["id"], [b["image"]])[0], b["cam"], float(b.get("turn") or 0))))


@routes.post("/anystudio/room/{id}")
@api
async def room(request):
    """The panorama of a place whose size is known, from its photo and the views that were made of it."""
    project, b = request.match_info["id"], await request.json()
    pictures = b["pictures"][:AnyStudioUnwrap.VIEWS]
    files = loadable(project, [p["image"] for p in pictures])
    paint = graphs.around if b["box"].get("ball") else graphs.any_room if "loop" in b["box"] else graphs.room
    graph = paint(files, {"box": b["box"], "views": [{"cam": p["cam"], "walls": p.get("walls")} for p in pictures]}, int(b["seed"]))
    for place, part in ("A long room, or one that is not a box,", "picture_flat"), ("An open place", "h3_around"):
        file = graphs.MODELS[part]
        if any(n["inputs"].get("lora_name") == file for n in graph.values()) and file not in installed():
            raise Refused(f"{place} needs {file}. Put it in ComfyUI/models/loras.")
    graph["save"] = graphs.node("SaveImage", images=["whole", 0], filename_prefix=f"storyboard/{project}/{stamp()}-room")
    return web.json_response(parts.timed(graph))


def _planned(project, panorama, sides):
    name = f"camera/plan-{os.path.splitext(os.path.basename(panorama))[0]}.png"
    source, path = store.path(project, panorama), store.path(project, name)
    if not os.path.isfile(path) or os.path.getmtime(path) < max(os.path.getmtime(source), os.path.getmtime(plan.__file__)):
        out = io.BytesIO()
        plan.plain(Image.open(io.BytesIO(_read(source))), sides).save(out, "PNG")
        _write(path, out.getvalue())
    return name


@routes.post("/anystudio/plan/{id}")
@api
async def plan_of(request):
    """The panorama of a place with plain surfaces, for the model that paints a frame in it."""
    project, b = request.match_info["id"], await request.json()
    loadable(project, [b["panorama"]])
    return web.json_response({"file": await asyncio.to_thread(_planned, project, b["panorama"], b["sides"])})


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
    DESCRIPTION = "Paints a character, prop, scenario or frame with a local picture model, from a text and reference pictures."
    FUNCTION = "make"
    RETURN_TYPES = ("IMAGE",)
    RETURN_NAMES = ("picture",)

    @classmethod
    def INPUT_TYPES(cls):
        link = lambda tip="": ("IMAGE", {"rawLink": True, "tooltip": tip})  # a link, not the pixels, goes into the workflow inside
        text = lambda tip: ("STRING", {"default": "", "multiline": True, "tooltip": tip})
        size = lambda n: ("INT", {"default": n, "min": 64, "max": 4096, "step": 16})
        return {
            "required": {"model": (list(pipeline.PAINTERS), {"tooltip": "Qwen Image 2.1, Flux 3 Klein, P-Image or MiniMax H3 Image"}), "prompt": text("What to paint. <image1> is the first picture."),
                         "width": size(1344), "height": size(768), "seed": ("INT", {"default": 0, "min": 0, "max": 2 ** 64 - 1})},
            "optional": {**{f"image{i}": link("A reference, in the order in which the text names them") for i in range(1, pipeline.REFERENCES + 1)},
                         "poses": link("Drawn skeletons for the model's pose ControlNet"),
                         "depth": link("Where everything is: how far it is from the camera, near is white (Qwen Image 2.1)"),
                         "room": link("With depth: the picture that {inside}, {there}, {sky} and {outside} are read from. Empty: the last image"),
                         "late_words": text("With depth: what is said of the images at every step. Beside it prompt is said without any image in the first quarter of the steps, so that depth settles where everything is. With soft both are said at every step, prompt of the place and late_words of the images"),
                         "made": ("STRING", {"forceInput": True, "tooltip": "What the surfaces of a room are made of, one sentence for each. {made: walls, floor} in the prompt stands for the sentences about these"}),
                         "things": ("STRING", {"forceInput": True, "tooltip": "What stands in a room, separated by commas. {things: In the room stand} in the prompt becomes these words with the things after them, or nothing when there are none"}),
                         "control": ("FLOAT", {"default": 1.0, "min": 0.0, "max": 2.0, "step": .05, "tooltip": "How closely the poses are followed. 1 is the tried setting of the model. With place and no poses: 0 for close-ups, 1 when people are small."}),
                         "loras": text('[{"name": file, "on": true, "strength": 1.0}] in the order in which they are applied. Empty: the usual ones of the model.'),
                         "place": link("The finished place"), "spots": link("White where something new belongs"), "view": link("The place from the wanted camera, with holes"),
                         "layout": (list(pipeline.LAYOUTS), {"tooltip": "How the subject is shown"}),
                         "lifelike": (list(pipeline.LIFELIKE), {"tooltip": "A second pass for real skin, cloth and surfaces"}),
                         "faces": text('[{"name": "Mara", "what": "woman", "face": 1}]: small faces are painted again from the pictures face1 to face6'),
                         **{f"face{i}": link("The face of somebody in faces") for i in range(1, pipeline.FACES + 1)},
                         "people": text('[{"at": [600, 200, 300, 560], "words": "Add the person from <image2> to <image1>. {pose}"}]: who is painted into the place, far to near, each in that part of it. With "without", the words without the look on the face, "strength" says how strong that look is'),
                         **{f"look{i}": link("The person, from the side that is seen") for i in range(1, parts.PEOPLE + 1)},
                         **{f"lines{i}": link("The pose of the person as coloured lines on black, as big as the picture") for i in range(1, parts.PEOPLE + 1)},
                         **{f"body{i}": link("The pose as a mannequin, as big as the picture. It is only told in words, for {pose}") for i in range(1, parts.PEOPLE + 1)},
                         "front": link("Things in front of the people or in their hands, on black, as big as the picture"), "front_spots": link("White where these things are"),
                         "front_words": text("What is said about them, once they are laid over the people in <image1>"),
                         "drawn": ("BOOLEAN", {"default": False, "tooltip": "The picture is drawn or painted, so lifelike keeps its art style"}),
                         "drawn_pose": ("BOOLEAN", {"default": False, "tooltip": "A reference is a drawn skeleton as big as the picture (Flux 3 Klein)"})},
            "hidden": {"unique_id": "UNIQUE_ID"},
        }

    @classmethod
    def IS_CHANGED(cls, **knobs):
        return json.dumps(sorted(installed()))  # a file that was added or removed changes the workflow inside

    def make(self, unique_id, **knobs):
        link = lambda name: pipeline.Outside(knobs[name]) if knobs.get(name) else None
        knobs["prompt"] = pipeline.told(knobs["prompt"], knobs.pop("made", ""), knobs.pop("things", ""))
        for name in ("poses", "depth", "room", "place", "spots", "view", "front", "front_spots"):
            knobs[name] = link(name)
        images = [v for v in (link(f"image{i}") for i in range(1, pipeline.REFERENCES + 1)) if v]
        pictures = {i: link(f"face{i}") for i in range(1, pipeline.FACES + 1)}
        crowd = {k: link(k) for k in knobs if re.fullmatch(r"(look|lines|body)\d+", k)}
        rest = {k: v for k, v in knobs.items() if k not in crowd and not re.fullmatch(r"(image|face)\d+", k)}
        graph, result = pipeline.expand(*pipeline.build(**rest, images=images, face_images=pictures, people_images=crowd, have=installed()), f"{unique_id}.")
        announce(graph)
        return {"result": (result,), "expand": graph}


def announce(graph):
    """Tells the app which parts are coming and how long each takes, so that its progress bar covers them all."""
    run = get_progress_state()
    PromptServer.instance.send_sync("anystudio.steps", {"prompt_id": run.prompt_id, "steps": parts.costs(graph)}, run.client_id)


class AnyStudioUnwrap:
    """Cuts the sides of a room out of its pictures along their edges, straightens them and lays them on one sheet, apart from each other. Where no picture shows a wall, it goes on in its own colours.
    An open place is a sphere: what is all around it, up and down, green where no picture shows it."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "unwrap"
    RETURN_TYPES = ("IMAGE", "INT", "INT", "STRING")
    RETURN_NAMES = ("sheet", "width", "height", "room")
    OUTPUT_TOOLTIPS = ("The draft that is painted over", "Its width", "Its height", "What Wrap needs to know")
    VIEWS = 6

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"picture": ("IMAGE",)},
                "optional": {"space": ("MOGE_GEOMETRY", {"tooltip": "The same picture, measured by MoGe"}),
                             "windows": ("STRING", {"forceInput": True, "tooltip": 'With space: where the windows are, so that the view out of them is not measured as a part of the room: [{"type":"window","box":[x1,y1,x2,y2]}], from 0 to 1000'}),
                             "room": ("STRING", {"default": "", "tooltip": 'In place of space, when the room is known: {"box": its size, "views": [{"cam": camera, "walls": where this picture has the four walls}]}, one for each picture'}),
                             "width": ("INT", {"default": sides.WIDE, "min": 512, "max": 4096, "step": 32, "tooltip": "Of the sheet of a room. An open place has its own"}),
                             "shape": (["box", "sphere"], {"tooltip": "With space: a room with corners, or an open place"}),
                             **{f"view{k}": ("IMAGE", {"tooltip": "The same room from another camera. Its camera is in room"}) for k in range(2, cls.VIEWS + 1)}}}

    def unwrap(self, picture, space=None, windows="", room="", width=sides.WIDE, shape="box", **views):
        if space is None:
            known = json.loads(room)
        else:
            points, normal = (space[k][0].cpu().numpy() for k in ("points", "normal"))
            up = look.horizon(points, normal) if shape == "sphere" else look.level(points, normal, look.floor_up(normal))
            focal = float(space["intrinsics"].reshape(-1, 3, 3)[0, 0, 0])
            high, wide = points.shape[:2]
            cam, _, place = look.camera([], up, math.degrees(2 * math.atan(.5 / focal)), wide / high, points)
            box = {"ball": {"x": 0, "z": 0, "r": sphere.RADIUS * 100}} if shape == "sphere" else look.scene(points, space["image"][0].cpu().numpy(), [], focal * wide, place, look.fixed(windows))["box"]
            known = {"box": box, "views": [{"cam": cam}]}
        pictures = [picture, *(views[k] for k in sorted(views))]
        seen = [(sides.pixels(paste.picture(p)), v["cam"], v.get("walls") or [None] * 4) for p, v in zip(pictures, known["views"])]
        sheet = sphere.sheet(seen, known["box"]) if known["box"].get("ball") else sides.sheet(seen, known["box"], width)
        return paste.tensor(sides.image(sheet)), sheet.shape[1], sheet.shape[0], json.dumps(known)


class AnyStudioWrap:
    """Takes the gaps out of the painted sheet of a room. What is left is its panorama: a box that is cut open and laid flat. The one of an open place goes all the way around, up and down."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "wrap"
    RETURN_TYPES = ("IMAGE",)
    RETURN_NAMES = ("panorama",)

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"sheet": ("IMAGE",), "room": ("STRING", {"forceInput": True, "tooltip": "From AnyStudio Unwrap a room"})},
                "optional": {"draft": ("IMAGE", {"tooltip": "The sheet before it was painted. An open place needs it"})}}

    def wrap(self, sheet, room, draft=None):
        painted, box = sides.pixels(paste.picture(sheet)), json.loads(room)["box"]
        if box.get("loop"):
            return (paste.tensor(sides.image(anyroom.closed(painted, box))),)
        return (paste.tensor(sides.image(sphere.closed(painted, sides.pixels(paste.picture(draft))) if box.get("ball") else sides.closed(painted, box))),)


class AnyStudioCorners:
    """Finds the corners of a room with any number of walls in its pictures, and cuts its sides out of them like AnyStudio Unwrap does it for a box. Only its size has to be known."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "find"
    OUTPUT_NODE = True
    RETURN_TYPES = ("IMAGE", "INT", "INT", "STRING", "BOOLEAN")
    RETURN_NAMES = ("sheet", "width", "height", "room", "flat")

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"room": ("STRING", {"tooltip": 'The size of the room and the camera of each picture: {"box": its size, "views": [{"cam": camera}]}'})},
                "optional": {name: kind for k in range(1, AnyStudioUnwrap.VIEWS + 1) for name, kind in ((f"picture{k}", ("IMAGE",)), (f"space{k}", ("MOGE_GEOMETRY",)))}}

    @staticmethod
    def measured(box, loop, turn):
        x, z = ([round(low * 100) + round((v - low) * 100) for v in line] for low, line in zip(loop.min(0).tolist(), loop.T.tolist()))
        whole = {**box, "a": round((box.get("a") or 0) + turn, 2), "x": [min(x), max(x)], "z": [min(z), max(z)], "loop": [list(corner) for corner in zip(x, z)]}
        if len(loop) == 4:  # it is a box
            del whole["loop"]
        return whole

    def find(self, room, **seen):
        known = json.loads(room)
        box = known["box"]
        wide, deep, high = (box["x"][1] - box["x"][0]) / 100, (box["z"][1] - box["z"][0]) / 100, box["h"] / 100
        views = [corners.seen(sides.pixels(paste.picture(seen[f"picture{k}"])), seen[f"space{k}"]["points"][0].cpu().numpy(), corners.within(v["cam"], box)) for k, v in enumerate(known["views"], 1)]
        if box["loop"]:  # they were found before, or somebody set them
            loop = np.array(box["loop"]) / 100
            views = corners.sized(views, high)
        else:
            loop, turn, views = corners.found(views, wide, deep, high)
            box = self.measured(box, loop, turn)
        if "loop" in box:
            sheet = anyroom.sheet(views, loop, high)
        else:
            sheet = sides.sheet([(photo, v["cam"], look.walls(points, corners.opened(cam)[0], 0) if n else [None] * 4) for n, ((photo, cam, points), v) in enumerate(zip(views, known["views"]))], box)
        return {"ui": {"storyboard": [json.dumps(box)]}, "result": (paste.tensor(sides.image(sheet)), sheet.shape[1], sheet.shape[0], json.dumps({"box": box}), "loop" in box)}


class AnyStudioText:
    """The text of Qwen with its pictures. The node of ComfyUI also reads all pictures for a negative text, which a picture without cfg never uses."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "read"
    RETURN_TYPES = ("CONDITIONING", "CONDITIONING")
    RETURN_NAMES = ("positive", "nothing")

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"clip": ("CLIP",), "vae": ("VAE",), "prompt": ("STRING", {"multiline": True}), "resolution": ("INT", {"default": 1024, "min": 0, "max": 4096})},
                "optional": {f"images.image_{i}": ("IMAGE",) for i in range(1, pipeline.REFERENCES + 1)}}

    def read(self, clip, vae, prompt, resolution, **images):
        from nodes import NODE_CLASS_MAPPINGS as known

        class Once:
            tokenize = staticmethod(lambda text, **more: None if text is None else clip.tokenize(text, **more))
            encode_from_tokens_scheduled = staticmethod(lambda tokens: [] if tokens is None else clip.encode_from_tokens_scheduled(tokens))

        return known["TextEncodeQwenImage21"].execute(Once, prompt, None, vae, resolution, images).args[:2]


class AnyStudioEnds:
    """What is there twice in a picture that goes all the way around is made the same at every step."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "tie"
    RETURN_TYPES = ("MODEL",)

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"model": ("MODEL",), "share": ("FLOAT", {"default": .33, "min": .01, "max": .5, "step": .001, "tooltip": "How much of the width is there twice"})}}

    def tie(self, model, share):
        import torch

        def tied(args):
            out = args["denoised"].clone()
            twice = round(out.shape[-1] * share)
            weight = torch.linspace(0, 1, twice, device=out.device, dtype=out.dtype)
            out[..., :twice] = out[..., -twice:] = out[..., :twice] * weight + out[..., -twice:] * (1 - weight)
            return out

        model = model.clone()
        model.set_model_sampler_post_cfg_function(tied)
        return (model,)


class AnyStudioClip:
    """Every clip of the app. It builds its own workflow from the knobs, see clips.py and docs/CLIP.md."""
    CATEGORY = "video/AnyStudio"
    DESCRIPTION = "Makes a clip with a local video model, from a text, pictures pinned in it, sounds and earlier clips, and paints the small faces again."
    FUNCTION = "make"
    RETURN_TYPES = ("VIDEO", "IMAGE", "AUDIO")
    RETURN_NAMES = ("video", "frames", "audio")

    @classmethod
    def INPUT_TYPES(cls):
        link = lambda kind, tip="": (kind, {"rawLink": True, "tooltip": tip})  # a link, not the pixels, goes into the workflow inside
        text = lambda tip: ("STRING", {"default": "", "multiline": True, "tooltip": tip})
        size = lambda n: ("INT", {"default": n, "min": 64, "max": 4096, "step": 16})
        return {
            "required": {"model": (list(clips.CLIP_MODELS), {"tooltip": "MiniMax H3"}), "prompt": text("What happens in the clip"),
                         "seconds": ("FLOAT", {"default": 3.0, "min": .1, "max": clips.MAXIMUM, "step": .1}), "width": size(672), "height": size(384),
                         "seed": ("INT", {"default": 0, "min": 0, "max": 2 ** 64 - 1}),
                         "quality": (list(clips.QUALITY), {"tooltip": "draft: the speed LoRA, in 4 steps. final: all the steps"}),
                         "loras": text('[{"name": file, "on": true, "strength": 1.0}] in the order in which they are applied. Empty: the usual ones of the model.'),
                         "keyframes": text('[{"key": 1, "at": 0}]: each picture key1 to key16 is pinned in the clip at its second')},
            "optional": {**{f"key{i}": link("IMAGE", "A picture pinned in the clip") for i in range(1, clips.KEYS + 1)},
                         **{f"image{i}": link("IMAGE", "A reference, in the order in which the text names them") for i in range(1, clips.IMAGES + 1)},
                         **{f"sound{i}": link("AUDIO", "A sound the clip follows") for i in range(1, clips.SOUNDS + 1)},
                         "videos": text('[{"video": 1, "seconds": 2.0}]: the earlier clips video1 to video3 are followed for that many seconds'),
                         **{f"video{i}": link("VIDEO", "An earlier clip to follow") for i in range(1, clips.VIDEOS + 1)},
                         "parts": text('[{"part": 1, "at": 2.0}]: the finished parts part1 to part16 are laid in from that second'),
                         **{f"part{i}": link("VIDEO", "A finished part to lay in") for i in range(1, clips.PARTS + 1)},
                         "faces": text('[{"name": "Mara", "what": "woman", "face": 1}]: small faces are painted again from the pictures face1 to face6'),
                         **{f"face{i}": link("IMAGE", "The face of somebody in faces") for i in range(1, parts.FACES + 1)}},
            "hidden": {"unique_id": "UNIQUE_ID"},
        }

    @classmethod
    def IS_CHANGED(cls, **knobs):
        return json.dumps(sorted(installed()))  # a file that was added or removed changes the workflow inside

    def make(self, unique_id, **knobs):
        def links(prefix, count):
            return {i: parts.Outside(knobs[f"{prefix}{i}"]) for i in range(1, count + 1) if knobs.get(f"{prefix}{i}")}
        g, result = clips.build(model=knobs["model"], prompt=knobs["prompt"], seconds=knobs["seconds"], width=knobs["width"], height=knobs["height"], seed=knobs["seed"],
                                quality=knobs["quality"], loras=knobs.get("loras", ""), keyframes=knobs.get("keyframes", ""), keys=links("key", clips.KEYS),
                                images=[v for _, v in sorted(links("image", clips.IMAGES).items())], sounds=[v for _, v in sorted(links("sound", clips.SOUNDS).items())],
                                videos=knobs.get("videos", ""), clips=links("video", clips.VIDEOS), parts=knobs.get("parts", ""), laid=links("part", clips.PARTS),
                                faces_text=knobs.get("faces", ""), face_images=links("face", parts.FACES), have=installed())
        graph, outputs = pipeline.expand(g, result, f"{unique_id}.")
        announce(graph)
        return {"result": outputs, "expand": graph}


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
        return {"required": {"answer": ("STRING", {"forceInput": True})},
                "optional": {"pose": ("MHR_POSE_DATA",), "space": ("MOGE_GEOMETRY",), "photo": ("IMAGE",), "shape": ("IMAGE",), "photo_cam": ("STRING", {"default": ""}),
                             "man": ("MHR_POSE_DATA", {"tooltip": "A man of 1.75 m who was painted into the empty place"}),
                             "known": ("STRING", {"forceInput": True, "tooltip": "Things in the empty place and how high they really are"})}}

    def found(self, answer, pose=None, space=None, photo=None, shape=None, photo_cam="", man=None, known=None):
        items = look.read(answer)
        up = look.floor_up(space["normal"][0].cpu().numpy()) if space and "normal" in space else None
        if pose is None:
            eye = look.far(items, space["points"][0].cpu().numpy(), up) if space else None
            return {"ui": {"storyboard": [json.dumps({"items": items, "eye": eye})]}}
        bodies = lambda pose: [p["pred_keypoints_3d"][look.JOINTS] + p["pred_cam_t"].reshape(1, 3) for p in pose["frames"][0]]
        people = bodies(pose)
        fov_x = math.degrees(2 * math.atan(.5 / float(space["intrinsics"].reshape(-1, 3, 3)[0, 0, 0])))
        # the biggest person is the centre of the set
        who = [i for i, x in enumerate(items) if x["t"] == "Character"][:len(people)]
        height, width = space["image"].shape[1:3]
        twins = look.twins([look.np.asarray(p["pred_keypoints_2d"])[look.JOINTS] for p in pose["frames"][0][:len(who)]], [items[i]["b"] for i in who], width, height)
        order = sorted((k for k in range(len(who)) if k not in twins), key=lambda k: -items[who[k]]["b"][2] * items[who[k]]["b"][3])
        people = [people[k] for k in order]
        image, raw = space["image"][0].cpu().numpy(), space["points"][0].cpu().numpy()
        focal = .5 * image.shape[1] / math.tan(math.radians(fov_x) / 2)
        empty = known is not None and not people and up is not None
        fixed = look.fixed(answer)

        def measured(up):
            things = look.known_things(known, up, focal, image.shape[1], image.shape[0]) if empty else []
            points = raw * (look.place_scale(raw, up, next(iter(bodies(man)), None) if man else None, things) if empty else look.match_scale(raw, people, focal))
            cam, figures, place = look.camera(people, up, fov_x, image.shape[1] / image.shape[0], points)
            return things, points, cam, figures, place, look.scene(points, image, people, focal, place, fixed) if place else None

        if up is not None:
            up = look.level(raw, space["normal"][0].cpu().numpy(), up)
        things, points, cam, figures, place, geo = measured(up)
        if empty and geo and geo["box"] and geo["box"]["open"]:
            level = look.horizon(raw, space["normal"][0].cpu().numpy())
            if level is not None:
                up = level
                things, points, cam, figures, place, geo = measured(up)
        if geo:
            geo["sizes"] = look.sizes(things, up, place)
        for k, figure in zip(order, figures):
            items[who[k]]["fig"] = figure
        out = {"items": items, "cam": cam, "floor": up is not None, "geo": geo, "shape": look.shape(points, place) if place else None}
        if photo is not None:
            seen = place and paste.Image.open(io.BytesIO(base64.b64decode(out["shape"])))
            out["room"] = {"cam": inside.camera(seen, cam, paste.picture(space["image"]), paste.picture(shape), json.loads(photo_cam), paste.picture(photo)) if seen else None}
        return {"ui": {"storyboard": [json.dumps(out)]}}


class AnyStudioDepth:
    """The surface and the walls of a view of a room, seen by a camera that is known."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "measure"
    OUTPUT_NODE = True
    RETURN_TYPES = ()

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"space": ("MOGE_GEOMETRY",), "cam": ("STRING", {"default": ""}), "turn": ("FLOAT", {"default": 0., "min": -180., "max": 180., "tooltip": "How the room is turned, in degrees"})}}

    def measure(self, space, cam, turn):
        points, place = inside.set_down(space["points"][0].cpu().numpy(), json.loads(cam))
        base, ground = place
        surface = (points[::4, ::4] * look.FLIP - ground) @ base.T
        return {"ui": {"storyboard": [json.dumps({"shape": look.shape(points, place), "walls": look.walls(surface, -ground @ base.T, turn)})]}}


class AnyStudioSides:
    """The views of a prop sheet, each in the middle of a picture of its own."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "cut"
    RETURN_TYPES = ("IMAGE",)

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"image": ("IMAGE",)}}

    def cut(self, image):
        import torch
        return (torch.cat([paste.tensor(v) for v in solid.cut(paste.picture(image))]),)


class AnyStudioSolid:
    """The shape of a prop, from what the depth model saw in the views of its sheet."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "make"
    OUTPUT_NODE = True
    RETURN_TYPES = ()

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"image": ("IMAGE",), "space": ("MOGE_GEOMETRY",)}}

    def make(self, image, space):
        out, shape, look = solid.made(paste.picture(image), space["points"].cpu().numpy())
        pictures = {"shape": base64.b64encode(shape).decode(), "look": base64.b64encode(look).decode()} if shape else {}
        return {"ui": {"storyboard": [json.dumps({**out, **pictures})]}}


class AnyStudioOutlines:
    """Which prop each spot of a photo shows, from the outlines that were found for their names: a picture with 1 for the first of them, 2 for the second, and 0 for none."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "label"
    OUTPUT_NODE = True
    RETURN_TYPES = ()

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"image": ("IMAGE",), "props": ("STRING", {"default": "[]", "tooltip": '[{"name": "wooden desk", "box": [x, y, width, height]}], from 0 to 1'})},
                "optional": {f"masks{k}": ("MASK", {"tooltip": "What was found for one word"}) for k in range(1, seat.MOST + 1)}}

    def label(self, image, props, **masks):
        props = json.loads(props)
        found = {word: masks[f"masks{k}"].cpu().numpy() > .5 for k, word in enumerate(seat.asked(props), 1)}
        out = io.BytesIO()
        Image.fromarray(seat.labelled(props, found, image.shape[2], image.shape[1])).save(out, "PNG")
        return {"ui": {"storyboard": [json.dumps({"outlines": base64.b64encode(out.getvalue()).decode()})]}}


class AnyStudioViews:
    """The people on a sheet, each in the middle of a picture of its own."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "cut"
    RETURN_TYPES = ("IMAGE",)

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"image": ("IMAGE",)}}

    def cut(self, image):
        import torch
        return (torch.cat([paste.tensor(v) for v in body.cut(paste.picture(image))]),)


class AnyStudioBody:
    """The mannequin of a character, from what the pose model saw in every view of the sheet."""
    CATEGORY = "video/AnyStudio/parts"
    FUNCTION = "make"
    OUTPUT_NODE = True
    RETURN_TYPES = ()

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"sam3d_body_model": ("SAM3D_BODY_MODEL",), "pose": ("MHR_POSE_DATA",)}}

    def make(self, sam3d_body_model, pose):
        import comfy.model_management
        import torch
        views = [people[0] for people in pose["frames"] if people]
        if not views:
            raise ValueError("No person was found on this picture.")
        comfy.model_management.load_model_gpu(sam3d_body_model)
        head = sam3d_body_model.model.head_pose
        rig, device = head.mhr, head.scale_mean.device
        mean = lambda key: torch.from_numpy(body.np.mean([v[key] for v in views], axis=0)).float()[None].to(device)
        none = lambda n: torch.zeros(1, n, device=device)
        vertices, points, joints = head.mhr_forward(none(3), none(3), none(130), none(2 * head.num_hand_comps), mean("scale_params"), mean("shape_params"),
                                                    none(head.num_face_comps), return_keypoints=True, return_joint_coords=True)
        flat = lambda t: t.detach().cpu().numpy()
        own, file = body.mannequin(views, flat(vertices[0]), flat(points[0]), flat(joints[0]), flat(rig.skel_joint_parents),
                                   (flat(rig.lbs_skin_indices), flat(rig.lbs_vert_indices), flat(rig.lbs_skin_weights)), pose["faces"])
        return {"ui": {"storyboard": [json.dumps({"j": own, "file": base64.b64encode(file).decode()})]}}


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
        return {"required": {"images": ("IMAGE",), "count": ("INT", {"default": 4, "min": 1, "max": clips.MOMENTS})}}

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
                "optional": {f"answer{i}": ("STRING", {"forceInput": True}) for i in range(clips.MOMENTS)}}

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


NODE_CLASS_MAPPINGS = {"AnyStudio": AnyStudio, "AnyStudioPicture": AnyStudioPicture, "AnyStudioClip": AnyStudioClip, "AnyStudioBoxes": AnyStudioBoxes, "AnyStudioFound": AnyStudioFound, "AnyStudioDepth": AnyStudioDepth,
                       "AnyStudioUnwrap": AnyStudioUnwrap, "AnyStudioWrap": AnyStudioWrap, "AnyStudioCorners": AnyStudioCorners, "AnyStudioEnds": AnyStudioEnds, "AnyStudioText": AnyStudioText,
                       "AnyStudioSides": AnyStudioSides, "AnyStudioSolid": AnyStudioSolid, "AnyStudioOutlines": AnyStudioOutlines,
                       "AnyStudioViews": AnyStudioViews, "AnyStudioBody": AnyStudioBody, "AnyStudioHead": AnyStudioHead, "AnyStudioFace": AnyStudioFace,
                       "AnyStudioMoments": AnyStudioMoments, "AnyStudioWay": AnyStudioWay, "AnyStudioFollow": AnyStudioFollow, "AnyStudioFaces": AnyStudioFaces}
for name, part in NODE_CLASS_MAPPINGS.items():
    part.DEV_ONLY = name not in ("AnyStudio", "AnyStudioPicture", "AnyStudioClip", "AnyStudioUnwrap", "AnyStudioWrap")  # people see the nodes that are for them
NODE_DISPLAY_NAME_MAPPINGS = {"AnyStudio": "AnyStudio", "AnyStudioPicture": "AnyStudio Picture", "AnyStudioClip": "AnyStudio Clip", "AnyStudioBoxes": "AnyStudio people boxes",
                              "AnyStudioFound": "AnyStudio found items", "AnyStudioDepth": "AnyStudio depth of a view", "AnyStudioUnwrap": "AnyStudio Unwrap a room", "AnyStudioWrap": "AnyStudio Close the gaps", "AnyStudioCorners": "AnyStudio corners of a room", "AnyStudioEnds": "AnyStudio join the ends of a panorama", "AnyStudioText": "AnyStudio text and pictures for Qwen", "AnyStudioSides": "AnyStudio views of a prop sheet", "AnyStudioSolid": "AnyStudio shape of a prop", "AnyStudioOutlines": "AnyStudio outlines of props",
                              "AnyStudioViews": "AnyStudio views of a sheet", "AnyStudioBody": "AnyStudio mannequin of a character",
                              "AnyStudioHead": "AnyStudio head of a person", "AnyStudioFace": "AnyStudio put a face back",
                              "AnyStudioMoments": "AnyStudio moments of a clip", "AnyStudioWay": "AnyStudio people in a clip",
                              "AnyStudioFollow": "AnyStudio follow a head", "AnyStudioFaces": "AnyStudio put the faces of a clip back"}
