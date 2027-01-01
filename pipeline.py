"""The inside of the AnyStudio Picture node, as a plain workflow with fixed ids. See docs/PICTURE.md.
Nothing here touches ComfyUI. A picture that goes in is a link, [node id, output]; `have` is the set of model and LoRA files that are there."""
import math
import re
from typing import NamedTuple

from . import faces, graphs
from .parts import FACES, MODELS, SPEED, Lora, Model, Outside, applied, chain, expand, needs, node, read_faces, read_loras, read_people, speed_lora

REFERENCES = 16  # image1 to image16: six people, props, samples and the map of a full frame
LAYOUTS = ("single", "grid", "turntable")
LIFELIKE = ("off", "people", "object", "place")
# steps that each speed LoRA is made for
STEPS = {MODELS["picture_fine"]: 8, MODELS["picture_fast"]: 5, MODELS["klein_fast"]: 8, MODELS["h3_refs_fast"]: 8}
# Without the speed LoRA a model takes its full number of steps. These are from ComfyUI's own templates:
FULL = {"qwen": 25,  # image_qwen_image_2_1_t2i: 25 steps, euler, simple
        "klein": 16,  # image_flux3_klein_distilled_t2i: the same model without PDD, 16 steps, euler, simple, no sigma shift
        "posed": 20}  # video_minimax_h3_r2v and video_minimax_h3_fun_controlnet_union: 20 steps, res_multistep, simple
H3_STRENGTH = 1.2  # what the H3 pose ControlNet was tried with. The knob `control` is a factor on it
SETTLED = 3  # steps after which the place and size of a person are decided; a strong look on the face from the first step on moves them
PERSON = 1.1e6  # pixels of the part around a person, however small it is in the picture
H3_PARTS = ("h3_refs", "h3_control", "h3_clip", "h3_vae")

POSTURE = ("This grey mannequin shows the pose of a person. Write one plain sentence of at most 30 words that starts with \"The person\". First the posture: stands, walks, runs, sits, kneels, "
           "crouches, bends forward or lies. Then what each arm does. Do not say left or right, do not say which way the person faces, do not mention feet, mannequin, colours or background.")

INSIDE = ("What does this picture of an empty room show? Answer in two or three lines. First the sides of the room that are seen, each with its colour, its material and where it is in the picture, like: on the left a wall of brown planks, above a white ceiling. "
          "Name the floor and the ceiling only when they are seen, and also the moulding and the skirting board. Then name each window, door, lamp and picture that is seen, with its colour and where it is in the picture. "
          "If no floor is seen, end with: The floor is not in the picture. Nothing about the style, the light or how sharp it is. Nothing else.")
THERE = ("What does this picture of a place show, from near to far? Answer in one or two lines: the ground, the buildings and things with where they are in the picture (on the left, in the middle, on the right), what is behind them, and the sky. "
         "Say the materials and colours. No people, and nothing about the style or how sharp it is. Nothing else.")
OUTSIDE = ("What is seen outside, through the windows of this room? Answer in one line of at most 20 words, only the things outside and their colours. "
           "Nothing about the room or the window itself. Nothing else.")
SKY = ("What does the sky in this picture look like? Answer in one line of at most 20 words: its colours from the horizon upwards, and its clouds. "
       "Nothing about the ground, the water or the style. Nothing else.")
SEEN = {"inside": (INSIDE, 160), "there": (THERE, 120), "outside": (OUTSIDE, 60), "ground": (graphs.UNDER, 40), "sky": (SKY, 60)}  # what these words in braces stand for, read from the picture of the room
MADE = re.compile(r"\{made: ([^{}]*)\}")
STANDS = re.compile(r"\{things: ([^{}]*)\}")
WET = re.compile(r"\{if water: ([^{}]*)\}")
OUTSIDE = re.compile(r"(?is)(?:water: *)?(yes|no)[ .]*(?:\n\s*(?:things: *)?(.*))?$")
NO_THING = re.compile(r"(?i)\b(sea|water|waves?|sky|clouds?|horizon|ground|deck|planks?|boards?|wood|sand|beach|shore|grass|dummy)$")
FAR = re.compile(r"\{far: ([^{}]*)\}")
AFAR = ('A painter needs to know how this looks from some distance: "%s". Describe it in two lines, from the left to the right: each main thing, how many there are, its shape, its material and its colour, and what it stands on. '
        "Only what the words mean, nothing that contradicts them. No people, no sky, no weather, and nothing about the style. Nothing else.")

LARGE = 4096  # the longest side of a sharp photo
CLOSE = 1024  # how large a thing in it is painted
THINGS = 6
CLOSER = ("Paint <image1> again as a sharp, finely detailed close-up in the same painted style. Every thing stays in its place, with its size, shape, colour and light. "
          "What is blurred or unclear becomes a clear, complete, real thing: each door, hinge, leg and edge is crisp and makes sense.")
REPAIR = ("<image1> is a picture of a place with parts missing, shown in flat grey. Paint every grey part, also at the borders, with the walls, floor, ceiling, ground, sky and things that belong there, "
          "as in <image2>, the same place from another camera. Keep everything else in <image1> exactly in its place. No grey is left.")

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
    depth: list = None
    room: list = None
    late_words: str = ""


ANGLE = "QI2.1_AnyAngle.safetensors"  # older films still list it as switched on
SPEEDS = MODELS["picture_fine"], MODELS["picture_fast"]  # in a few steps the model leaves what it should paint over


def _speeds(*files):
    return tuple(Lora(f, SPEED, files) for f in files)


def usual(model, have, poses=False):
    """The LoRAs that a model comes with here, in the order in which they are applied. Files that are gone are listed too."""
    if model == "qwen":
        fine, fast = _speeds(*SPEEDS)
        return [fine if fine.file in have or fast.file not in have else fast]
    if model == "klein":
        return list(_speeds(MODELS["klein_fast"]))
    if model == "h3image":
        return []
    if poses:
        return list(_speeds(MODELS["h3_refs_fast"]))
    return [Lora(MODELS["pimage"], "model", (MODELS["pimage"],))]


def _refs(g, key, name, links, first=1):
    """The pictures go into the inputs `name` of a part, in their order."""
    for i, link in enumerate(links, first):
        g[key]["inputs"][name.format(i)] = link


def _quick(*asked):
    """Qwen with the attention of ComfyUI that is quicker and paints the same. Without a card that can do it, ComfyUI takes the usual one."""
    g = graphs._qwen(*asked)
    del g["fast"]
    g["quick"] = node("ModelAttentionBackend", model=["unet", 0], attention="comfy kitchen attention")
    return g


def qwen(job, have):
    if job.view is not None and job.place is None:
        raise ValueError("view needs place: the good picture of the same place")
    # the picture that is painted over, in its own size: at any other size everything in it moves
    over = job.view or (job.place if job.poses is None else None)
    images = [p for p in (over, job.view and job.place) if p] + list(job.images)
    g = _quick(job.prompt or (REPAIR if job.view else ""), len(images), job.width, job.height, job.seed)
    _refs(g, "text", "images.image_{}", images)
    loras = applied(job.loras, have, [] if over else usual("qwen", have), foreign=(ANGLE, *SPEEDS) if over else (ANGLE,))
    last = chain(g, loras)
    speed = speed_lora(loras)
    g["sample"]["inputs"]["steps"] = STEPS[speed[1]] if speed else FULL["qwen"]
    if over:
        side = round(math.sqrt(job.width * job.height))
        g["text"]["inputs"]["resolution"] = side
        if job.spots is not None:
            g["new"] = node("ImageToMask", image=job.spots, channel="red")
            g["wider"] = node("GrowMask", mask=["new", 0], expand=round(side / 36), tapered_corners=True)
            g["known"] = node("VAEEncode", pixels=over, vae=["vae", 0])
            g["size"] = node("SetLatentNoiseMask", samples=["known", 0], mask=["wider", 0])
            if job.view or not job.control:  # from pure noise, with euler, some seeds leave the holes as flat colour or paint them harsh
                g["sample"]["inputs"]["sampler_name"] = "dpmpp_2m_sde"
            else:  # from pure noise small people grow or lose their pose, at 0.8 they stay cut-outs
                g["sample"]["inputs"]["denoise"] = 1 - 0.1 * job.control
    if job.poses is not None and MODELS["picture_control"] in have:
        g["patch"] = node("ModelPatchLoader", name=MODELS["picture_control"])
        g["control"] = node("ZImageFunControlnet", model=last, model_patch=["patch", 0], vae=["vae", 0], image=job.poses, strength=job.control, start_percent=0.0, end_percent=1.0)
        if job.place is not None and job.spots is not None:
            g["place"] = node("ImageScale", image=job.place, upscale_method="lanczos", width=job.width, height=job.height, crop="center")
            g["new"] = node("ImageToMask", image=job.spots, channel="red")
            g["control"]["inputs"].update(inpaint_image=["place", 0], mask=["new", 0])
        last = ["control", 0]
    if job.depth is not None:  # it settles where everything is and is let go early, or its torn edges are painted too
        g["patch"] = node("ModelPatchLoader", name=MODELS["picture_control"])
        g["control"] = node("ZImageFunControlnet", model=last, model_patch=["patch", 0], vae=["vae", 0], image=job.depth, strength=.9, start_percent=0.0, end_percent=0.6)  # at 0.8 a rug may lie there twice, at 1 the pictures on the walls get lost
        side = round(math.sqrt(job.width * job.height))
        g["text"]["inputs"]["resolution"] = min(side, 1024)  # with larger references a large picture is white where depth is; with smaller ones a painted room ends in ragged strokes
        g["sample"]["inputs"]["sampler_name"] = "dpmpp_2m_sde"  # with euler some seeds stay white at the borders, with euler_ancestral some are soft
        free, last = last, ["shift", 0]
        g["shift"] = node("ModelSamplingAuraFlow", model=["control", 0], shift=3.0)  # more steps settle where everything is, or boards and mouldings stay faint
        asked = {key: f"{{{key}}}" for key in SEEN if f"{{{key}}}" in job.prompt}
        for key in asked:
            g[key] = graphs.think(*SEEN[key])
            g[key]["inputs"]["images.image1"] = images[0] if key == "ground" else job.room or images[-1]  # under the camera it is the same on every side, and the photo knows it
        far = FAR.search(job.prompt)
        if far:
            asked["far"], g["far"] = far[0], graphs.think(AFAR % far[1], 120)

        def told(name, words, seen):
            for key, find in [(key, find) for key, find in asked.items() if find in words]:
                g[f"{name}_{key}"] = node("StringReplace", string=words, find=find, replace=[key, 0])
                words = [f"{name}_{key}", 0]
            g[name] = {**g["text"], "inputs": {**{k: v for k, v in g["text"]["inputs"].items() if not k.startswith("images.")}, "prompt": words}}
            _refs(g, name, "images.image_{}", seen)

        told("text", job.prompt, [] if job.late_words else images)
        if job.late_words:  # with the words alone beside them, while everything finds its place, the camera of a good picture does not win. The words alone paint the greys of the depth picture
            told("late", job.late_words, images)
            g["both"] = node("ConditioningCombine", conditioning_1=["late", 0], conditioning_2=["text", 0])
            steps, sampler = (g["sample"]["inputs"][k] for k in ("steps", "sampler_name"))
            part = lambda k, first, end, text, latent, model="cache": node(
                "KSamplerAdvanced", model=[model, 0], positive=[text, 0], negative=["text", 1], latent_image=[latent, 0], noise_seed=job.seed + k, steps=steps, cfg=1,
                sampler_name=sampler, scheduler="simple", start_at_step=first, end_at_step=end, add_noise="disable" if first else "enable", return_with_leftover_noise="enable" if end < steps else "disable")
            settled, stands = max(1, round(steps / 4)), round(steps * 5 / 8)
            g["begin"], g["middle"], g["sample"] = part(0, 0, settled, "both", "size"), part(1, settled, stands, "late", "begin"), part(2, stands, steps, "late", "middle", "free_cache")
            g["free"] = {**g["shift"], "inputs": {**g["shift"]["inputs"], "model": free}}  # a model that never had a ControlNet keeps the pictures in its cache, which is many times quicker
            g["free_cache"] = {**g["cache"], "inputs": {**g["cache"]["inputs"], "model": ["free", 0]}}
    g["cache"]["inputs"]["model"] = last
    return g


def loaders(model):
    """What every picture of this model loads, for the workflow around the node. Nothing uses these parts, but without them ComfyUI forgets the models of one picture before it paints the next."""
    g = graphs.PICTURE[model][1]("", 0, 0, 0, 0)
    kept = {k: g[k] for k in ("unet", "clip", "vae")}
    if model == "qwen":
        kept["patch"] = node("ModelPatchLoader", name=MODELS["picture_control"])
    return {f"kept_{k}": n for k, n in kept.items()}


def klein(job, have):
    g = graphs._klein(job.prompt, len(job.images), job.width, job.height, job.seed)
    if job.images:
        _refs(g, "refs", "images.image{}", job.images, first=0)
        if job.drawn_pose:  # Klein puts things where the reference has them, so the skeleton has to be as big as the picture
            g["refs"]["inputs"]["resolution.megapixels"] = round(max(1, job.width * job.height / 1024 ** 2), 3)
    del g["fast"]
    loras = applied(job.loras, have, usual("klein", have))
    last = chain(g, loras)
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
    g["shift"]["inputs"]["model"] = chain(g, applied(job.loras, have, usual("pimage", have), foreign=(MODELS["h3_refs_fast"],)))
    return g


def h3image(job, have):
    g = graphs._h3image(job.prompt, len(job.images), job.width, job.height, job.seed)
    _refs(g, "text", "images.image_{}", job.images)
    g["sample"]["inputs"]["model"] = chain(g, applied(job.loras, have, []))
    return g


def _posed(job, have):
    """MiniMax H3 with its pose ControlNet: 22 frames in which the people only settle into their pose, and one of them is the picture.
    The control ends early, so H3 paints skin and cloth on its own; much stronger than this, or up to the last step, burns the skin."""
    width, height = job.width, job.height
    g = {"unet": node("UNETLoader", unet_name=MODELS["h3_refs"], weight_dtype="default")}
    loras = applied(job.loras, have, usual("pimage", have, poses=True), foreign=(MODELS["pimage"],))
    last = chain(g, loras)
    speed = speed_lora(loras)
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
    "h3image": Model(h3image, False, False, False, lambda n: f"<Picture {n}>", (6, 6)),
}


def _laid_out(prompt, layout):
    if layout not in LAYOUTS:
        raise ValueError(f"layout must be one of {', '.join(LAYOUTS)}")
    return " ".join(p for p in (prompt, SENTENCE[layout]) if p)


def told(prompt, made, things=""):
    """{made: walls, floor} becomes what the vision model said of these surfaces of a room, {things: words} the words with the things it found there, and {if water: words} the words if it saw some."""
    outside = OUTSIDE.match(things.strip())
    if outside:
        things = ", ".join(t for t in re.split(r"\s*,\s*", (outside[2] or "").strip(" .\n")) if not NO_THING.search(t))
    prompt = WET.sub(lambda m: m[1] if outside and outside[1].lower() == "yes" else "", prompt)
    things = re.sub(r"(?i)^(none|nothing|no)\b.*", "", things.strip(), flags=re.S).rstrip(".")
    prompt = STANDS.sub(lambda m: f"{m[1]} {things}." if things else "", prompt)
    said = re.split(r"(?<=\.)\s+", made.strip())
    return MADE.sub(lambda m: " ".join(s for name in m[1].split(", ") for s in said if s.startswith(f"The {name} ")), prompt)


def words(model, prompt="", layout="single", view=False):
    """The text that step 2 gives to the model, for the app to show."""
    prompt = _laid_out(prompt, layout)
    if view and not prompt:
        prompt = REPAIR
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


def _people(g, job, people, pictures, have):
    """One person after the other is painted into the place, the last one on top. Only the part around them is painted, enlarged, and goes back with a soft edge.
    The pose comes as lines, and as a sentence that the text model writes about the mannequin: lines alone sometimes make a sitting person stand."""
    end = g["result"]
    for k, ((x, y, w, h), says, without, strength) in enumerate(people, 1):
        look, lines, mannequin = (pictures.get(f"{name}{k}") for name in ("look", "lines", "body"))
        if not look or not lines or ("{pose}" in says and not mannequin):
            raise ValueError(f"people: connect look{k}, lines{k} and body{k}")
        side = h // 8  # as wide as the room around a person allows: what is painted again is a little darker, and a narrow edge shows as a box in the sky
        big = math.sqrt(PERSON / (w * h))
        size = {"width": round(w * big / 32) * 32, "height": round(h * big / 32) * 32}
        cut = lambda image: node("ImageCrop", image=image, width=w, height=h, x=x, y=y)
        enlarged = lambda image: node("ImageScale", image=image, upscale_method="lanczos", crop="disabled", **size)
        own = _quick(says, 3, size["width"], size["height"], job.seed)
        del own["result"]
        own["cache"]["inputs"]["model"] = chain(own, [(f"own{i}", *rest) for i, (_, *rest) in enumerate(applied(job.loras, have, [], foreign=(ANGLE, *SPEEDS)), 1)])
        own["sample"]["inputs"].update(steps=FULL["qwen"], sampler_name="dpmpp_2m_sde")  # the pose is alike from seed to seed, with euler less
        own.update({
            "part": cut(end), "image1": enlarged(["part", 0]), "drawn": cut(lines), "image3": enlarged(["drawn", 0]),
            "small": node("ImageScale", image=["decode", 0], upscale_method="lanczos", width=w, height=h, crop="disabled"),
            "whole": node("SolidMask", value=1.0, width=w, height=h),
            "soft": node("FeatherMask", mask=["whole", 0], left=side * (x > 0), top=side // 2 * (y > 0), right=side * (x + w < job.width), bottom=side // 2 * (y + h < job.height)),
            "back": node("ImageCompositeMasked", destination=end, source=["small", 0], x=x, y=y, resize_source=False, mask=["soft", 0]),
        })
        own["text"]["inputs"].update({"resolution": 0, "images.image_2": look})
        texts = {"text": says}
        if without and strength != 1:  # the look on the face is what is different between the two texts, and cfg makes it stronger or weaker
            texts["plain"] = without
            own["plain"] = {**own["text"], "inputs": {**own["text"]["inputs"], "prompt": without}}
            steps = lambda first, last, cfg, latent: node(
                "KSamplerAdvanced", model=["cache", 0], positive=["text", 0], negative=["plain", 0], latent_image=[latent, 0], noise_seed=job.seed, steps=FULL["qwen"], cfg=cfg,
                sampler_name="dpmpp_2m_sde", scheduler="simple", start_at_step=first, end_at_step=last,
                add_noise="disable" if first else "enable", return_with_leftover_noise="disable" if first else "enable")
            own["begin"], own["sample"] = steps(0, SETTLED, 1, "size"), steps(SETTLED, FULL["qwen"], strength, "begin")
        if "{pose}" in says:
            own.update({"stands": cut(mannequin), "seen": enlarged(["stands", 0]), "pose": graphs.think(POSTURE, 120)})
            own["pose"]["inputs"]["images.image1"] = ["seen", 0]
            for name, text in texts.items():
                own[f"{name}_words"] = node("StringReplace", string=text, find="{pose}", replace=["pose", 0])
                own[name]["inputs"]["prompt"] = [f"{name}_words", 0]
        shared = lambda name: name in ("unet", "quick", "clip", "vae", "cache") or name.startswith("own")
        named = lambda name: ("person_" if name in ("cache",) else "") + name if shared(name) else f"person{k}_{name}"
        inside = lambda v: [named(v[0]), v[1]] if isinstance(v, list) and v is not end and not isinstance(v, Outside) else v
        g.update({named(name): {**n, "inputs": {i: inside(v) for i, v in n["inputs"].items()}} for name, n in own.items()})
        end = [f"person{k}_back", 0]
    g["result"] = end


def _front(g, job, words, front, spots, have):
    """Things in front of a person, or in their hands: they are laid over the people and only their part is painted again."""
    over = job._replace(prompt=words, images=(), poses=None, view=None, place=["laid", 0], spots=spots)
    own = qwen(over, have)
    end = own.pop("result")
    own["laid"] = node("ImageCompositeMasked", destination=g["result"], source=front, x=0, y=0, resize_source=False, mask=["new", 0])
    shared = ("unet", "quick", "clip", "vae")
    inside = lambda v: [f"front_{v[0]}", v[1]] if isinstance(v, list) and v is not g["result"] and not isinstance(v, Outside) and v[0] not in shared else v
    g.update({k if k in shared else f"front_{k}": {**n, "inputs": {i: inside(v) for i, v in n["inputs"].items()}} for k, n in own.items()})
    g["result"] = [f"front_{end[0]}", end[1]]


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


def build(model="qwen", prompt="", width=1024, height=1024, seed=0, images=(), poses=None, control=1.0, loras="", place=None, spots=None, view=None,
          layout="single", lifelike="off", faces="", face_images=None, people="", people_images=None, front=None, front_spots=None, front_words="",
          depth=None, room=None, late_words="", drawn=False, drawn_pose=False, have=frozenset()):
    """The workflow of one picture, and the link to it: references, paint, people, things in front of them, lifelike, faces."""
    if model not in PAINTERS:
        raise ValueError(f"model must be one of {', '.join(PAINTERS)}")
    how = PAINTERS[model]
    if view is not None and not how.view:
        raise ValueError("Only Qwen Image 2.1 paints a place from another camera")
    if depth is not None and model != "qwen":
        raise ValueError("Only Qwen Image 2.1 follows a depth picture")
    if lifelike not in LIFELIKE:
        raise ValueError(f"lifelike must be one of {', '.join(LIFELIKE)}")
    if len(images) > REFERENCES:
        raise ValueError(f"A picture takes at most {REFERENCES} references")
    who, crowd = read_faces(faces), read_people(people)
    if crowd and (model != "qwen" or place is None):
        raise ValueError("people needs Qwen Image 2.1 and place, the picture they are painted into")
    if front is not None and not (crowd and front_spots is not None and front_words):
        raise ValueError("front needs people, front_spots and front_words")
    job = Job(_laid_out(prompt, layout), width, height, seed, tuple(images), poses if how.poses else None, control, read_loras(loras), place, spots, view, drawn_pose, depth, room, late_words)
    if place is not None and not prompt and (crowd or (view is None and spots is None)):  # without words the place is already good
        g = {"place": node("ImageScale", image=place, upscale_method="lanczos", width=width, height=height, crop="center"), "result": ["place", 0]}
    else:
        g = how.paint(job, have)
    if crowd:
        _people(g, job, crowd, people_images or {}, have)
    if front is not None:
        _front(g, job, front_words, front, front_spots, have)
    needs(g, have)
    if lifelike != "off":
        _lifelike(g, job, lifelike_words(lifelike, drawn, job.prompt), have)
    _faces(g, job, who, face_images or {}, have)
    return g, g.pop("result")


def close_ups(things, width, height):
    """The squares around the things of a place that are painted again, the largest first: (left, top, side) in pixels. things: boxes, 0..1."""
    out = []
    for x, y, w, h in sorted(things, key=lambda b: -b[2] * b[3]):
        l, t, r, b = x * width, y * height, (x + w) * width, (y + h) * height
        side = round(min(width, height, max(192, 1.9 * max(r - l, b - t))))
        if side * 1.5 > CLOSE or any(p + s / 10 < l and r < p + s * .9 and q + s / 10 < t and b < q + s * .9 for p, q, s in out):  # sharp already, or in another square
            continue
        out.append((min(max(0, round((l + r - side) / 2)), width - side), min(max(0, round((t + b - side) / 2)), height - side), side))
    return out[:THINGS]


def sharp(photo, things, width, height, seed):
    """The picture of a place again, larger, with its things painted close up, so that a camera near them has something to see."""
    k = max(1, LARGE // max(width, height))
    g = {"photo": node("LoadImage", image=photo), "large": node("ImageScale", image=["photo", 0], upscale_method="lanczos", width=width * k, height=height * k, crop="disabled")}
    end = ["large", 0]
    for n, (x, y, side) in enumerate(close_ups(things, width, height), 1):
        x, y, side = x * k, y * k, side * k
        own = graphs._qwen(CLOSER, 1, CLOSE, CLOSE, seed)
        del own["fast"], own["result"]
        own["cache"]["inputs"]["model"] = ["unet", 0]
        own["sample"]["inputs"].update(steps=FULL["qwen"], sampler_name="dpmpp_2m_sde")
        soft = side // 8
        own.update({
            "part": node("ImageCrop", image=end, width=side, height=side, x=x, y=y),
            "image1": node("ImageScale", image=["part", 0], upscale_method="lanczos", width=CLOSE, height=CLOSE, crop="disabled"),
            "small": node("ImageScale", image=["decode", 0], upscale_method="lanczos", width=side, height=side, crop="disabled"),
            "whole": node("SolidMask", value=1.0, width=side, height=side),
            "soft": node("FeatherMask", mask=["whole", 0], left=soft, top=soft, right=soft, bottom=soft),
            "back": node("ImageCompositeMasked", destination=end, source=["small", 0], x=x, y=y, resize_source=False, mask=["soft", 0]),
        })
        named = lambda name: name if name in ("unet", "clip", "vae", "cache") else f"thing{n}_{name}"
        inside = lambda v: [named(v[0]), v[1]] if isinstance(v, list) and v is not end else v
        g.update({named(name): {**part, "inputs": {i: inside(v) for i, v in part["inputs"].items()}} for name, part in own.items()})
        end = [f"thing{n}_back", 0]
    return g, end


def capabilities(model):
    how = PAINTERS[model]
    return {"poses": how.poses, "place": how.place, "view": how.view, "steps": list(how.steps)}


def loras(model, have):
    """What the app lists for a model: its own LoRAs, also those that only come in with poses."""
    found, seen, always = [], set(), {u.file for u in usual(model, have)}
    for when, args in (("", {}), ("poses", {"poses": True})):
        if when and not PAINTERS[model].poses:
            continue
        for u in usual(model, have, **args):
            if u.file not in seen:
                seen.add(u.file)
                found.append({"name": u.file, "role": u.role, "strength": 1.0, "there": u.file in have, **({"with": when} if when and u.file not in always else {})})
    return found
