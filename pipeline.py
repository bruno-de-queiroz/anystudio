"""The inside of the AnyStudio Picture node, as a plain workflow with fixed ids. See docs/PICTURE.md.
Nothing here touches ComfyUI. A picture that goes in is a link, [node id, output]; `have` is the set of model and LoRA files that are there."""
import json
import math
import re
from typing import Callable, NamedTuple

from . import faces, graphs
from .graphs import MODELS, node

REFERENCES = 16  # image1 to image16: six people, props, samples and the map of a full frame
FACES = 6
LAYOUTS = ("single", "grid", "turntable")
LIFELIKE = ("off", "people", "object", "place")
SPEED = "speed"
# steps that each speed LoRA is made for
STEPS = {MODELS["picture_fine"]: 8, MODELS["picture_fast"]: 5, MODELS["klein_fast"]: 8, MODELS["h3_refs_fast"]: 8}
# Without the speed LoRA a model takes its full number of steps. These are from ComfyUI's own templates:
FULL = {"qwen": 25,  # image_qwen_image_2_1_t2i: 25 steps, euler, simple
        "klein": 16,  # image_flux3_klein_distilled_t2i: the same model without PDD, 16 steps, euler, simple, no sigma shift
        "posed": 20}  # video_minimax_h3_r2v and video_minimax_h3_fun_controlnet_union: 20 steps, res_multistep, simple
H3_STRENGTH = 1.2  # what the H3 pose ControlNet was tried with. The knob `control` is a factor on it
H3_PARTS = ("h3_refs", "h3_control", "h3_clip", "h3_vae")

EMPTY = "Everything exists only one time. The place is empty, nobody is in it. No text."
TURN = "Change the camera angle from <image1> to <image2>. " + EMPTY
REPAIR = ("Repair <image1>, a damaged picture of a place. The camera, the framing and the position of every wall and thing stay exactly as they are. "
          "The flat grey patches are missing parts: fill them with what belongs there. Straighten bent edges, and paint torn or melted things new and whole. "
          "<image2> is a good picture of the same place from another camera: look there what each thing is, but keep the camera and the framing of <image1>. " + EMPTY)

SIX = ("Six full-body views in one row, all at the same height, feet on the same line, with the same wide space between them and to the edges. From left to right: "
       "1. front view, looking at the camera; 2. three-quarter front view, the body and the nose point to the left and both eyes are seen; 3. exact side view, the nose points to the left; "
       "4. straight from behind; 5. exact side view, the nose points to the right; 6. three-quarter front view, the body and the nose point to the right and both eyes are seen. "
       "Every view shows the very same person, with exactly the same face, age, skin, hair and hairstyle, at the same size and in the same even light. "
       "Relaxed standing pose, arms hanging a little away from the body, the whole person seen from head to shoes in every view. "
       "Plain light grey background, soft even studio light without strong shadows. No lines, no borders, no labels, no text.")
ROWS = ("First row, four views of the very same object side by side, at the same size and well apart from each other: seen from the front, from its side, from the back, and straight from above. "
        "Second row, the same object in two other positions or forms that such an object has in daily use, for example open, folded or lying down. "
        "Every view shows the whole object. Plain light grey background, even light. No people, no hands, no other objects, no labels, no text.")
SENTENCE = {"single": "", "turntable": SIX, "grid": ROWS}

SURFACES = ("Edit <image1>. Keep everything exactly where it is: every object and person, their number, shape, size, position, pose and expression, the camera, the light, the colours "
            "and all writing. Change only the surfaces, so that it becomes an unretouched photograph of ")
ALIVE = ("natural skin with visible, uneven pores and slightly uneven colour, a few messy strands and flyaway hairs, some small moles, one faint small scar, "
         "a face that is not perfectly symmetric, lint and creases in the clothes")
PHOTO = {
    "people": SURFACES + f"people as they are in real life: the same faces, not older than before and without new lines or wrinkles, with {ALIVE}. No smoothing, no beauty filter, no 3D render.",
    "object": SURFACES + "an object that was used every day for years: fine scratches, dull and worn edges, smudges, dust and dirt in the gaps, tiny dents, uneven colour. Not new, no 3D render.",
    "new": SURFACES + ("a brand new, unused object as it is in real life: the natural texture of each material, fine seams, soft and slightly uneven reflections. "
                       "Clean, without any scratches, dust or wear. No 3D render."),
    "place": SURFACES + ("a real place that is used every day: the natural texture of wood, plaster, stone, cloth, glass and metal, scuffs, small stains, dust in the corners, "
                         "slightly uneven colour. No smoothing, no 3D render."),
}
# a drawn, painted or 3D picture shows the same marks of life, only rendered its own way
STYLED = "all of it rendered only in the art style of the picture, with its own kind of lines, shapes, colours and shading. Not a photograph"
MARKS = {
    "people": ("life", "a few messy strands and flyaway hairs, slightly uneven skin colour, some small moles or freckles, one small old scar, a face that is not perfectly symmetric, "
                       "and creases in the clothes", " Nobody looks older than before."),
    "object": ("long used thing", "scratches, chipped and dull edges, stains, dirt in the gaps, small dents, faded and uneven colour, a shape that is a little crooked", ""),
    "place": ("long used place", "scuffs, small stains, chipped edges, dust in the corners, faded and uneven colour, lines that are not quite straight", ""),
}
NEW = re.compile(r"\b(brand[- ]?new|unused|never used|unworn|factory[- ]new|mint condition|(just|fresh|straight) (out of|from) the (box|shop|factory))\b", re.I)


class Lora(NamedTuple):
    file: str
    role: str  # speed, view or model
    fills: tuple  # the files that do the same job: naming one of them replaces this one


class Job(NamedTuple):
    """The knobs, as every model gets them."""
    prompt: str = ""
    width: int = 1024
    height: int = 1024
    seed: int = 0
    images: tuple = ()
    poses: list = None
    control: float = 1.0
    loras: tuple = ()  # [(file, on, strength)], empty: the usual ones
    place: list = None
    spots: list = None
    view: list = None
    drawn_pose: bool = False


class Model(NamedTuple):
    paint: Callable  # (job, have) -> workflow with a "result" link
    poses: bool  # its ControlNet follows drawn poses
    place: bool  # it keeps a finished place
    view: bool  # it paints a place from another camera
    naming: Callable  # how it was taught to call the pictures
    steps: tuple  # with and without its speed LoRA


def read_loras(text):
    """[(file, on, strength)] from the JSON of the knob."""
    like = 'It looks like [{"name": "file.safetensors", "on": true, "strength": 1.0}]'
    if not str(text or "").strip():
        return ()
    try:
        items = json.loads(text)
    except ValueError:
        raise ValueError(f"loras is not JSON. {like}") from None
    if not isinstance(items, list):
        raise ValueError(f"loras must be a list. {like}")
    out = []
    for item in items:
        if not isinstance(item, dict) or not isinstance(item.get("name"), str) or not item["name"]:
            raise ValueError(f"Every entry of loras needs a name. {like}")
        on, strength = item.get("on", True), item.get("strength", 1.0)
        if not isinstance(on, bool):
            raise ValueError(f"loras: \"on\" of {item['name']} must be true or false")
        if isinstance(strength, bool) or not isinstance(strength, (int, float)) or not math.isfinite(strength):
            raise ValueError(f"loras: the strength of {item['name']} must be a number")
        out.append((item["name"], on, float(strength)))
    return tuple(out)


def read_faces(text):
    """[(name, what they are, number of the face picture)] from the JSON of the knob."""
    like = 'It looks like [{"name": "Mara", "what": "woman", "face": 1}]'
    if not str(text or "").strip():
        return []
    try:
        items = json.loads(text)
    except ValueError:
        raise ValueError(f"faces is not JSON. {like}") from None
    if not isinstance(items, list) or len(items) > FACES:
        raise ValueError(f"faces must be a list of at most {FACES} people. {like}")
    out = []
    for k, item in enumerate(items, 1):
        if not isinstance(item, dict) or not all(isinstance(item.get(x), str) and item[x] for x in ("name", "what")):
            raise ValueError(f"Every entry of faces needs a name and what they are. {like}")
        face = item.get("face", k)
        if isinstance(face, bool) or not isinstance(face, int) or not 1 <= face <= FACES:
            raise ValueError(f"faces: \"face\" of {item['name']} must be a number from 1 to {FACES}, for the input face1 to face{FACES}")
        out.append((item["name"], item["what"], face))
    return out


def _speeds(*files):
    return tuple(Lora(f, SPEED, files) for f in files)


def usual(model, have, poses=False, view=False):
    """The LoRAs that a model comes with here, in the order in which they are applied. Files that are gone are listed too."""
    if model == "qwen":
        fine, fast = _speeds(MODELS["picture_fine"], MODELS["picture_fast"])
        angle = [Lora(MODELS["angle"], "view", (MODELS["angle"],))] if view else []
        return angle + [fine if fine.file in have or fast.file not in have else fast]
    if model == "klein":
        return list(_speeds(MODELS["klein_fast"]))
    if poses:
        return list(_speeds(MODELS["h3_refs_fast"]))
    return [Lora(MODELS["pimage"], "model", (MODELS["pimage"],))]


def _applied(job, have, mine, foreign=()):
    """[(id, file, strength, role)] of the LoRAs that are on and there. A usual one that the list does not name keeps its place; on: false switches it off."""
    named = {name for name, _, _ in job.loras}
    listed = [(name, on, strength) for name, on, strength in job.loras if name not in foreign]
    out, ids, n = [], set(), 0
    for file, on, strength in [(u.file, True, 1.0) for u in mine if not named & set(u.fills)] + listed:
        if not on or file not in have:
            continue
        own = next((u for u in mine if file in u.fills), None)
        key = own and {"view": "angle"}.get(own.role, "fast")
        if not key or key in ids:
            n += 1
            key = f"lora{n}"
        ids.add(key)
        out.append((key, file, strength, own.role if own else ""))
    return out


def _chain(g, loras):
    """The LoRAs one after the other on the model. Gives the end of the chain."""
    last = ["unet", 0]
    for key, file, strength, _ in loras:
        if file == MODELS["klein_fast"]:  # this one has a loader of its own, which also gives the sigmas
            g[key] = node("Flux3PDDLoader", model=last, pdd_name=file, steps="8", lora_strength=strength)
        else:
            g[key] = node("LoraLoaderModelOnly", model=last, lora_name=file, strength_model=strength)
        last = [key, 0]
    return last


def _speed(loras):
    return next(((key, file) for key, file, _, role in loras if role == SPEED), None)


def _turned(job, have):
    return any(role == "view" for *_, role in _applied(job, have, usual("qwen", have, view=True)))


def _refs(g, key, name, links, first=1):
    """The pictures go into the inputs `name` of a part, in their order."""
    for i, link in enumerate(links, first):
        g[key]["inputs"][name.format(i)] = link


def qwen(job, have):
    view = job.view is not None
    images, prompt = list(job.images), job.prompt
    if view:
        if job.place is None:
            raise ValueError("view needs place: the good picture of the same place")
        turned = _turned(job, have)
        # AnyAngle wants the good picture first, whatever its model card says, or the camera does not move
        images = ([job.place, job.view] if turned else [job.view, job.place]) + images
        prompt = prompt or (TURN if turned else REPAIR)
    g = graphs._qwen(prompt, len(images), job.width, job.height, job.seed)
    _refs(g, "text", "images.image_{}", images)
    del g["fast"]
    loras = _applied(job, have, usual("qwen", have, view=view))
    last = _chain(g, loras)
    speed = _speed(loras)
    g["sample"]["inputs"]["steps"] = STEPS[speed[1]] if speed else FULL["qwen"]
    if job.poses is not None and MODELS["picture_control"] in have:
        g["patch"] = node("ModelPatchLoader", name=MODELS["picture_control"])
        g["control"] = node("ZImageFunControlnet", model=last, model_patch=["patch", 0], vae=["vae", 0], image=job.poses, strength=job.control, start_percent=0.0, end_percent=1.0)
        if job.place is not None and job.spots is not None and not view:
            g["place"] = node("ImageScale", image=job.place, upscale_method="lanczos", width=job.width, height=job.height, crop="center")
            g["new"] = node("ImageToMask", image=job.spots, channel="red")
            g["control"]["inputs"].update(inpaint_image=["place", 0], mask=["new", 0])
        last = ["control", 0]
    g["cache"]["inputs"]["model"] = last
    return g


def klein(job, have):
    g = graphs._klein(job.prompt, len(job.images), job.width, job.height, job.seed)
    if job.images:
        _refs(g, "refs", "images.image{}", job.images, first=0)
        if job.drawn_pose:  # Klein puts things where the reference has them, so the skeleton has to be as big as the picture
            g["refs"]["inputs"]["resolution.megapixels"] = round(max(1, job.width * job.height / 1024 ** 2), 3)
    del g["fast"]
    loras = _applied(job, have, usual("klein", have))
    last = _chain(g, loras)
    pdd = next((key for key, file, _, _ in loras if file == MODELS["klein_fast"]), None)
    if pdd:
        g["shift"]["inputs"]["model"] = last
        g["sample"]["inputs"]["sigmas"] = [pdd, 1]
    else:
        del g["shift"]
        g["sigmas"] = node("BasicScheduler", model=last, scheduler="simple", steps=FULL["klein"], denoise=1)
        g["sampler"]["inputs"]["sampler_name"] = "euler"
        g["guider"]["inputs"]["model"] = last
        g["sample"]["inputs"]["sigmas"] = ["sigmas", 0]
    return g


def pimage(job, have):
    if job.poses is not None and all(MODELS[p] in have for p in H3_PARTS):
        return _posed(job, have)
    g = graphs._pimage(job.prompt, len(job.images[:9]), job.width, job.height, job.seed)
    _refs(g, "text", "images.image_{}", job.images[:9])
    del g["fast"]
    g["shift"]["inputs"]["model"] = _chain(g, _applied(job, have, usual("pimage", have), foreign=(MODELS["h3_refs_fast"],)))
    return g


def _posed(job, have):
    """MiniMax H3 with its pose ControlNet: 22 frames in which the people only settle into their pose, and one of them is the picture.
    The control ends early, so H3 paints skin and cloth on its own; much stronger than this, or up to the last step, burns the skin."""
    width, height = job.width, job.height
    g = {"unet": node("UNETLoader", unet_name=MODELS["h3_refs"], weight_dtype="default")}
    loras = _applied(job, have, usual("pimage", have, poses=True), foreign=(MODELS["pimage"],))
    last = _chain(g, loras)
    speed = _speed(loras)
    g.update({
        "shift": node("MiniMaxH3SigmaShift", model=last, shift_video=12.0, shift_audio=3.0),
        "clip": node("CLIPLoader", clip_name=MODELS["h3_clip"], type="minimax", device="default"),
        "vae": node("VAELoader", vae_name=MODELS["h3_vae"]),
        "patch": node("ModelPatchLoader", name=MODELS["h3_control"]),
        "control": node("MiniMaxH3FunControlNetApply", model=["shift", 0], model_patch=["patch", 0], vae=["vae", 0], strength=round(H3_STRENGTH * job.control, 3),
                        start_percent=0.0, end_percent=.6, control_video=job.poses),
        "text": node("MiniMaxH3ReferenceToVideo", clip=["clip", 0], vae=["vae", 0], prompt=graphs._named(job.prompt, PAINTERS["pimage"].naming),
                     width=width, height=height, length=22, ref_image_size="match"),
        "noise": node("RandomNoise", noise_seed=job.seed),
        "sampler": node("KSamplerSelect", sampler_name="euler" if speed else "res_multistep"),
        "sigmas": node("BasicScheduler", model=["control", 0], scheduler="simple", steps=STEPS[speed[1]] if speed else FULL["posed"], denoise=1),
        "guider": node("BasicGuider", model=["control", 0], conditioning=["text", 0]),
        "sample": node("SamplerCustomAdvanced", noise=["noise", 0], guider=["guider", 0], sampler=["sampler", 0], sigmas=["sigmas", 0], latent_image=["text", 1]),
        "decode": node("VAEDecode", samples=["sample", 0], vae=["vae", 0]),
        "frame": node("ImageFromBatch", image=["decode", 0], batch_index=graphs.POSED_FRAME, length=1),
        "result": ["frame", 0],
    })
    refs = list(job.images)
    if job.place is not None:
        g["place"] = node("ImageScale", image=job.place, upscale_method="lanczos", width=width, height=height, crop="center")
        refs.insert(0, ["place", 0])
    _refs(g, "text", "ref_images.ref_image_{}", refs[:9], first=0)
    return g


PAINTERS = {
    "qwen": Model(qwen, True, True, True, lambda n: f"<image{n}>", (8, FULL["qwen"])),
    "klein": Model(klein, False, False, False, lambda n: f"<ref_image_{n - 1}>", (8, FULL["klein"])),
    "pimage": Model(pimage, True, True, False, lambda n: f"<Picture {n}>", (8, 8)),
}


def _laid_out(prompt, layout):
    if layout not in LAYOUTS:
        raise ValueError(f"layout must be one of {', '.join(LAYOUTS)}")
    return " ".join(p for p in (prompt, SENTENCE[layout]) if p)


def words(model, prompt="", layout="single", view=False, loras="", have=frozenset()):
    """The text that step 2 gives to the model, for the app to show."""
    prompt = _laid_out(prompt, layout)
    if view and not prompt:
        prompt = TURN if _turned(Job(loras=read_loras(loras)), have) else REPAIR
    return graphs._named(prompt, PAINTERS[model].naming)


def lifelike_words(kind, drawn, prompt):
    """What the second pass is asked for, or nothing: a drawn thing that is new gets no marks."""
    new = kind == "object" and NEW.search(prompt)
    if not drawn:
        return PHOTO["new" if new else kind]
    if new:
        return ""
    whose, marks, after = MARKS[kind]
    plain = "" if kind == "place" else " the plain background"
    return (f"Edit <image1>. Keep the art style, every object and person, their number, size, position, pose and expression, the camera, the light,{plain} and all writing. "
            f"Only add the marks of a {whose} to the surfaces, clearly seen in every view and at the same place: {marks}, {STYLED}.{after}")


def _lifelike(g, job, text, have):
    """Qwen adds real surfaces without moving anything. It keeps its own, tested setup."""
    if not text or not all(MODELS[m] in have for m in ("picture", "picture_fine", "picture_clip", "picture_vae")):
        return
    last = g["result"]
    more = graphs._fine(graphs._qwen(text, 1, job.width, job.height, job.seed))
    end = more.pop("result")
    more["text"]["inputs"]["images.image_1"] = last
    inside = lambda v: [f"finish_{v[0]}", v[1]] if isinstance(v, list) and v[0] in more and v is not last else v
    g.update({f"finish_{k}": {**n, "inputs": {i: inside(v) for i, v in n["inputs"].items()}} for k, n in more.items()})
    g["result"] = [f"finish_{end[0]}", end[1]]


def _faces(g, job, who, pictures, have):
    """The small faces are painted again. Left out when the models are not there."""
    if not who or not all(MODELS[m] in have for m in graphs.FACES):
        return
    for name, _, face in who:
        if pictures.get(face) is None:
            raise ValueError(f"faces: connect a picture to face{face}, the face of {name}")
    result = g.pop("result")
    g["save"] = node("SaveImage", images=result)
    graphs.faces(g, [(name, what, "") for name, what, _ in who], faces.question([(name, what) for name, what, _ in who]), job.seed)
    for k, (_, _, face) in enumerate(who, 1):
        del g[f"face{k}_image2"]
        g[f"face{k}_text"]["inputs"]["images.image_2"] = pictures[face]
    g["result"] = g.pop("save")["inputs"]["images"]


def _needs(g, have):
    """A missing model says which file it needs."""
    loaders = {"UNETLoader": ("unet_name", "diffusion_models"), "CLIPLoader": ("clip_name", "text_encoders"), "VAELoader": ("vae_name", "vae")}
    for n in g.values():
        if isinstance(n, dict) and n["class_type"] in loaders:
            key, folder = loaders[n["class_type"]]
            if n["inputs"][key] not in have:
                raise ValueError(f"The picture needs {n['inputs'][key]}. Put it in ComfyUI/models/{folder}.")


def build(model="qwen", prompt="", width=1024, height=1024, seed=0, images=(), poses=None, control=1.0, loras="", place=None, spots=None, view=None,
          layout="single", lifelike="off", faces="", face_images=None, drawn=False, drawn_pose=False, have=frozenset()):
    """The workflow of one picture, and the link to it: references, paint, lifelike, faces."""
    if model not in PAINTERS:
        raise ValueError(f"model must be one of {', '.join(PAINTERS)}")
    how = PAINTERS[model]
    if view is not None and not how.view:
        raise ValueError("Only Qwen Image 2.1 paints a place from another camera")
    if lifelike not in LIFELIKE:
        raise ValueError(f"lifelike must be one of {', '.join(LIFELIKE)}")
    if len(images) > REFERENCES:
        raise ValueError(f"A picture takes at most {REFERENCES} references")
    who = read_faces(faces)
    job = Job(_laid_out(prompt, layout), width, height, seed, tuple(images), poses if how.poses else None, control, read_loras(loras), place, spots, view, drawn_pose)
    g = how.paint(job, have)
    _needs(g, have)
    if lifelike != "off":
        _lifelike(g, job, lifelike_words(lifelike, drawn, job.prompt), have)
    _faces(g, job, who, face_images or {}, have)
    return g, g.pop("result")


class Outside(list):
    """A link to a part outside the node. It keeps its id, also when a part inside has the same one."""


def expand(g, result, prefix):
    """The workflow with ids that are unique in the whole job, and the same in every run: they start with the id of the node."""
    at = lambda v: list(v) if isinstance(v, Outside) else [prefix + v[0], v[1]] if isinstance(v, list) else v
    return {prefix + k: {**n, "inputs": {i: at(v) for i, v in n["inputs"].items()}} for k, n in g.items()}, at(result)


def capabilities(model):
    how = PAINTERS[model]
    return {"poses": how.poses, "place": how.place, "view": how.view, "steps": list(how.steps)}


def loras(model, have):
    """What the app lists for a model: its own LoRAs, also those that only come in with poses or a view."""
    found, seen = [], set()
    for when, args in (("", {}), ("view", {"view": True}), ("poses", {"poses": True})):
        if (when == "view" and not PAINTERS[model].view) or (when == "poses" and not PAINTERS[model].poses):
            continue
        for u in usual(model, have, **args):
            if u.file not in seen:
                seen.add(u.file)
                found.append({"name": u.file, "role": u.role, "strength": 1.0, "there": u.file in have, **({"with": when} if when else {})})
    return found
