"""The ComfyUI workflows the storyboard runs, and the settings of each picture model. Plain dictionaries in API format, local models only.
How a picture is put together is in pipeline.py."""
import json
import math
import re

from . import seat, sides, sphere
from .parts import MODELS, node

def _named(prompt, form):
    return re.sub(r"<image(\d+)>", lambda m: form(int(m[1])), prompt)


def _qwen(prompt, count, width, height, seed):
    """Qwen calls the pictures <image1>, <image2>..., as the app does."""
    g = {
        "unet": node("UNETLoader", unet_name=MODELS["picture"], weight_dtype="default"),
        "fast": node("LoraLoaderModelOnly", model=["unet", 0], lora_name=MODELS["picture_fast"], strength_model=1.0),
        "cache": node("QwenImage21Cache", model=["fast", 0], device="auto", dtype="default"),
        "clip": node("CLIPLoader", clip_name=MODELS["picture_clip"], type="qwen_image", device="default"),
        "vae": node("VAELoader", vae_name=MODELS["picture_vae"]),
        "text": node("AnyStudioText", clip=["clip", 0], vae=["vae", 0], prompt=prompt, resolution=1024),
        "size": node("EmptyLatentImage", width=width, height=height, batch_size=1),
        "sample": node("KSampler", model=["cache", 0], positive=["text", 0], negative=["text", 1], latent_image=["size", 0],
                       seed=seed, steps=5, cfg=1, sampler_name="euler", scheduler="simple", denoise=1),
        "decode": node("VAEDecode", samples=["sample", 0], vae=["vae", 0]),
        "result": ["decode", 0],
    }
    for i in range(1, count + 1):
        g["text"]["inputs"][f"images.image_{i}"] = [f"image{i}", 0]
    return g


def _fine(g):
    g["fast"]["inputs"]["lora_name"] = MODELS["picture_fine"]
    g["sample"]["inputs"]["steps"] = 8
    return g


def _klein(prompt, count, width, height, seed):
    """The app writes <image1>, <image2>... in its prompts; each model gets them the way it was trained on."""
    shift = math.log(16)
    g = {
        "unet": node("UNETLoader", unet_name=MODELS["klein"], weight_dtype="default"),
        "fast": node("Flux3PDDLoader", model=["unet", 0], pdd_name=MODELS["klein_fast"], steps="8", lora_strength=1.0),
        "shift": node("ModelSamplingFlux", model=["fast", 0], max_shift=shift, base_shift=shift, width=1024, height=1024),
        "clip": node("CLIPLoader", clip_name=MODELS["klein_clip"], type="flux3", device="default"),
        "vae": node("VAELoader", vae_name=MODELS["klein_vae"]),
        "text": node("CLIPTextEncode", clip=["clip", 0], text=_named(prompt, lambda n: f"<ref_image_{n - 1}>")),
        "none": node("CLIPTextEncode", clip=["clip", 0], text=""),
        "size": node("EmptyFlux2LatentImage", width=width, height=height, batch_size=1),
        "noise": node("RandomNoise", noise_seed=seed),
        "sampler": node("KSamplerSelect", sampler_name="dpmpp_sde"),
        "guider": node("CFGGuider", model=["shift", 0], positive=["text", 0], negative=["none", 0], cfg=1),
        "sample": node("SamplerCustomAdvanced", noise=["noise", 0], guider=["guider", 0], sampler=["sampler", 0], sigmas=["fast", 1], latent_image=["size", 0]),
        "decode": node("VAEDecode", samples=["sample", 0], vae=["vae", 0]),
        "result": ["decode", 0],
    }
    if count:
        g["refs"] = node("ReferenceMultiLatent", positive=["text", 0], negative=["none", 0], vae=["vae", 0], resolution="resize", **{"resolution.megapixels": 1.0})
        for i in range(1, count + 1):
            g["refs"]["inputs"][f"images.image{i - 1}"] = [f"image{i}", 0]
        g["guider"]["inputs"].update(positive=["refs", 0], negative=["refs", 1])
    return g


def _pimage(prompt, count, width, height, seed):
    """P-Image is a lora on MiniMax H3 that makes stills. It is trained on big pictures, so it works at double size."""
    g = {
        "unet": node("UNETLoader", unet_name=MODELS["h3_frames"], weight_dtype="default"),
        "fast": node("LoraLoaderModelOnly", model=["unet", 0], lora_name=MODELS["pimage"], strength_model=1.0),
        "shift": node("MiniMaxH3SigmaShift", model=["fast", 0], shift_video=1.0, shift_audio=1.0),
        "clip": node("CLIPLoader", clip_name=MODELS["pimage_clip"], type="minimax", device="default"),
        "vae": node("VAELoader", vae_name=MODELS["pimage_vae"]),
        "text": node("PH3ImageConditioning", clip=["clip", 0], vae=["vae", 0], prompt=_named(prompt, lambda n: f"<Picture {n}>"), width=width * 2, height=height * 2),
        "noise": node("RandomNoise", noise_seed=seed),
        "sampler": node("KSamplerSelect", sampler_name="er_sde"),
        "sigmas": node("ManualSigmas", sigmas="1.0, 0.984753, 0.967905, 0.951688, 0.925372, 0.881923, 0.810083, 0.528718, 0.0"),
        "guider": node("BasicGuider", model=["shift", 0], conditioning=["text", 0]),
        "sample": node("SamplerCustomAdvanced", noise=["noise", 0], guider=["guider", 0], sampler=["sampler", 0], sigmas=["sigmas", 0], latent_image=["text", 1]),
        "decode": node("VAEDecode", samples=["sample", 0], vae=["vae", 0]),
        "small": node("ImageScale", image=["decode", 0], upscale_method="lanczos", width=width, height=height, crop="disabled"),
        "result": ["small", 0],
    }
    for i in range(1, min(count, 9) + 1):
        g["text"]["inputs"][f"images.image_{i}"] = [f"image{i}", 0]
    return g


def _h3image(prompt, count, width, height, seed):
    """MiniMax H3 Image redraws its first picture, and keeps everything where it is. Much more than two megapixels, and it loses things."""
    g = {
        "unet": node("UNETLoader", unet_name=MODELS["h3_image"], weight_dtype="default"),
        "clip": node("CLIPLoader", clip_name=MODELS["h3_clip"], type="minimax", device="default"),
        "vae": node("VAELoader", vae_name=MODELS["h3_image_vae"]),
        "text": node("MiniMaxH3ImageConditioning", clip=["clip", 0], vae=["vae", 0], prompt=_named(prompt, lambda n: f"<Picture {n}>"), width=round(width / 32) * 32, height=round(height / 32) * 32),
        "none": node("ConditioningZeroOut", conditioning=["text", 0]),
        "sample": node("KSampler", model=["unet", 0], positive=["text", 0], negative=["none", 0], latent_image=["text", 1],
                       seed=seed, steps=6, cfg=1, sampler_name="euler", scheduler="simple", denoise=1),
        "decode": node("VAEDecode", samples=["sample", 0], vae=["vae", 0]),
        "result": ["decode", 0],
    }
    for i in range(1, count + 1):
        g["text"]["inputs"][f"images.image_{i}"] = [f"image{i}", 0]
    return g


# name shown in the app, workflow, model files it needs
PICTURE = {
    "qwen": ("Qwen Image 2.1", _qwen, ("picture", "picture_fast", "picture_clip", "picture_vae")),
    "klein": ("Flux 3 Klein", _klein, ("klein", "klein_fast", "klein_clip", "klein_vae")),
    "pimage": ("P-Image (MiniMax H3)", _pimage, ("h3_frames", "pimage", "pimage_clip", "pimage_vae")),
    "h3image": ("MiniMax H3 Image", _h3image, ("h3_image", "h3_clip", "h3_image_vae")),
}


POSED = ("h3_refs", "h3_refs_fast", "h3_control", "h3_clip", "h3_vae")
POSED_FRAME = 19  # of 22: everybody holds the pose, and the end of a clip is a little worse


def think(question, length, seed=None):
    """The vision model answers. The same question gets the same answer, unless there is a seed: then it is another try."""
    ask = {"clip": ["clip", 0], "prompt": question, "max_length": length, "sampling_mode": "off"}
    if seed:
        ask.update({"sampling_mode": "on", **{f"sampling_mode.{k}": v for k, v in dict(temperature=1.0, top_k=64, top_p=.95, min_p=.02, repetition_penalty=1.0, presence_penalty=0.0, seed=seed).items()}})
    return {"class_type": "TextGenerateV2", "inputs": ask}


FACES = ("picture", "picture_fast", "picture_clip", "picture_vae", "body")


def faces(g, who, question, seed):
    """Paints the small faces of a finished picture again. g: the workflow that makes the picture. who: [(name, what they are, picture of the face)].
    Each face is a run of its own on a big square: several in one run mix, and take longer. Who is not found, turned away or big already costs nothing."""
    made, last = g["save"]["inputs"]["images"], ["face_from", 0]
    new = {
        "face_from": node("SplitImageWithAlpha", image=made),  # Qwen's pictures have a fourth channel, which the body model refuses
        "face_clip": node("CLIPLoader", clip_name=MODELS["picture_clip"], type="qwen_image", device="default"),
        "face_ask": {"class_type": "TextGenerateV2", "inputs": {"clip": ["face_clip", 0], "prompt": question, "max_length": 500, "sampling_mode": "off", "images.image1": last}},
        "face_boxes": node("AnyStudioBoxes", image=last, answer=["face_ask", 0]),
        "face_body": node("SAM3DBody_Loader", model_file=MODELS["body"]),
        "face_pose": node("SAM3DBody_Predict", sam3d_body_model=["face_body", 0], image=last, bboxes=["face_boxes", 0], run_hand_refinement=False, fov=0.0, batch_size=8),
    }
    shared = {}
    for k, (name, what, picture_of) in enumerate(who, 1):
        ask = (f"Restore the unclear picture <image1> into a sharp one. The {what} in the middle is the person in <image2>: give exactly that face, as old as there, with natural eyes, nose and mouth. "
               "Keep everything else of <image1> exactly as it is: the art style, the pose, the direction of the head and of the eyes, the expression, the size and place of the head, the hair, the clothes, "
               "what covers a part of the face, the light and colours, and everything behind. One picture, no sheet, no text.")
        one = _qwen(ask, 2, 1024, 1024, seed)
        done = one.pop("result")
        one["text"]["inputs"]["resolution"] = 512  # as good as 1024 for one head, and three times faster to read
        same = {"unet", "fast", "cache", "clip", "vae", "size"}
        shared = shared or {n: one[n] for n in same}
        at = lambda v: [("face_" + v[0]) if v[0] in same else f"face{k}_{v[0]}", v[1]] if isinstance(v, list) else v
        for n, x in one.items():
            new[at([n, 0])[0]] = {**x, "inputs": {i: at(v) for i, v in x["inputs"].items()}}
        new[f"face{k}_image1"] = node("AnyStudioHead", image=last, answer=["face_ask", 0], pose=["face_pose", 0], name=name)
        new[f"face{k}_image2"] = node("LoadImage", image=picture_of)
        new[f"face{k}"] = node("AnyStudioFace", image=[f"face{k - 1}", 0] if k > 1 else last, spot=[f"face{k}_image1", 1], painted=at(done))
    g.update(new)
    g["save"]["inputs"]["images"] = [f"face{len(who)}", 0]
    return g


def pose(text, seed):
    """A pose in words becomes joints: a picture of somebody in that pose, and the 3D body model reads it."""
    prompt = (f"Full-body photo of one person alone in an empty light grey studio with a plain floor. The pose: {text} The whole body from head to feet is in the picture with room around it, "
              "seen a little from the side at chest height. Tight plain clothes, bare arms, so both arms, both hands and both legs are clearly seen. Things the pose needs, like a seat, are plain grey boxes. No other people, no text.")
    g = _qwen(prompt, 0, 1024, 1024, seed)
    g.pop("result")
    whole = '[{"type":"person","name":"pose","box":[0,0,1000,1000]},{"type":"place","name":"studio"}]'
    for name in ("depth", "space", "fov", "body", "pose", "found", "boxes"):
        g[name] = extract("", [""])[name]
    g["space"]["inputs"]["image"] = g["pose"]["inputs"]["image"] = g["boxes"]["inputs"]["image"] = ["color", 0]
    g["color"] = node("SplitImageWithAlpha", image=["decode", 0])  # the 3D models take no transparency
    g["boxes"]["inputs"]["answer"] = g["found"]["inputs"]["answer"] = whole
    return g


def picture_models(files, nodes):
    """The picture models this computer can run. files(folder) lists file names. posed: its pose ControlNet is there too."""
    have = {f for folder in ("diffusion_models", "loras", "text_encoders", "vae", "model_patches") for f in files(folder)}
    needs = {"klein": "Flux3PDDLoader", "pimage": "PH3ImageConditioning", "qwen": "TextEncodeQwenImage21", "h3image": "MiniMaxH3ImageConditioning"}
    posed = {"pimage": "MiniMaxH3FunControlNetApply" in nodes and all(MODELS[p] in have for p in POSED),
             "qwen": "ZImageFunControlnet" in nodes and all(MODELS[p] in have for p in ("picture_control", "picture_fine"))}
    return [{"id": k, "name": name, "posed": posed.get(k, False)} for k, (name, _, parts) in PICTURE.items() if needs[k] in nodes and all(MODELS[p] in have for p in parts)]


MAN = ("Add one man, 175 cm tall, to <image1>. He stands upright on the ground, a few metres away from the camera, arms at his sides, facing the camera, his whole body from head to shoes in the picture. "
       "He has the right size next to the doors, furniture and other things around him. Keep everything else in <image1> exactly as it is.")
WHERE = ('Where is the man? Answer only with JSON: [{"type":"person","name":"man","box":[x1,y1,x2,y2]}]. '
         "Box values go from 0 to 1000 across the width and height of the image. The box is around the whole body, from head to shoes.")

KNOWN = ("Which things in this picture stand on the ground and have a real height that everybody knows? For example a door, a chair, a table, a bench, a car, a bed, a stove, a barrel. "
         'Answer only with a JSON list of at most 8, each separate and seen from top to bottom: [{"name":"door","cm":205,"box":[x1,y1,x2,y2]}]. '
         '"cm" is how high such a thing really is, from the ground to its top. Box values go from 0 to 1000 across the width and height of the image, and the box ends exactly at the top and at the ground. '
         "Leave out things that do not stand on the ground, are cut off, or can have any size, such as trees, rocks, houses and boats.")


def known(g):
    """An empty place is measured with the things in it that have a known height."""
    g["known"] = think(KNOWN, 700)
    g["known"]["inputs"]["images.image1"] = ["frame", 0]
    g["found"]["inputs"]["known"] = ["known", 0]


def measured(g, seed):
    """A man of known height is painted into a copy of the empty place, as one more thing to measure it with."""
    man = _qwen(MAN, 1, 1024, 1024, seed or 1)
    end = man.pop("result")
    del man["fast"], man["clip"], man["size"]
    man["cache"]["inputs"]["model"] = ["unet", 0]
    man["image1"] = node("ImageScaleToTotalPixels", image=["frame", 0], upscale_method="lanczos", megapixels=1.0, resolution_steps=32)
    man["known"] = node("VAEEncode", pixels=["image1", 0], vae=["vae", 0])
    man["sample"]["inputs"].update(latent_image=["known", 0], steps=25)
    man["picture"] = node("SplitImageWithAlpha", image=end)  # the body model refuses a fourth channel
    man["ask"] = think(WHERE, 120)
    man["ask"]["inputs"]["images.image1"] = ["picture", 0]
    man["boxes"] = node("AnyStudioBoxes", image=["picture", 0], answer=["ask", 0])
    man["pose"] = {**g["pose"], "inputs": {**g["pose"]["inputs"], "image": ["picture", 0], "bboxes": ["boxes", 0]}}
    own = lambda v: [f"man_{v[0]}", v[1]] if isinstance(v, list) and v[0] in man and v != ["frame", 0] else v
    g.update({f"man_{name}": {**n, "inputs": {k: own(v) for k, v in n["inputs"].items()}} for name, n in man.items()})
    g["found"]["inputs"]["man"] = ["man_pose", 0]


def extract(question, images, seed=None, room=None, names_only=False, empty=False, man=False):
    """images: the frame, then the pictures of things that already have a name. room: photo, shape and camera of the place in which the camera is looked for.
    names_only: what is in it and how far away, without bodies and camera. empty: it is an empty place, whose size is measured, also with a painted man."""
    g = {
        "frame": node("LoadImage", image=images[0]),
        "clip": node("CLIPLoader", clip_name=MODELS["picture_clip"], type="qwen_image", device="default"),
        "ask": think(question, 1536, seed),
        "boxes": node("AnyStudioBoxes", image=["frame", 0], answer=["ask", 0]),
        "depth": node("LoadMoGeModel", model_name=MODELS["depth"]),
        "space": node("MoGeInference", moge_model=["depth", 0], image=["frame", 0], resolution_level=9, fov_x_degrees=0, batch_size=1,
                      force_projection=True, apply_mask=True, refine_steps=3),
        "fov": node("MoGeGeometryToFOV", moge_geometry=["space", 0], axis="vertical", unit="degrees"),
        "body": node("SAM3DBody_Loader", model_file=MODELS["body"]),
        "pose": node("SAM3DBody_Predict", sam3d_body_model=["body", 0], image=["frame", 0], bboxes=["boxes", 0], run_hand_refinement=False,
                     fov=["fov", 0], batch_size=8),
        "found": node("AnyStudioFound", answer=["ask", 0], pose=["pose", 0], space=["space", 0]),
    }
    g["ask"]["inputs"]["images.image1"] = ["frame", 0]
    for i, name in enumerate(images[1:], 2):
        g[f"known{i}"] = node("LoadImage", image=name)
        g["ask"]["inputs"][f"images.image{i}"] = [f"known{i}", 0]
    if names_only:
        g["found"] = node("AnyStudioFound", answer=["ask", 0], space=["space", 0])
        return {k: n for k, n in g.items() if k in ("frame", "clip", "ask", "depth", "space", "found") or k.startswith("known")}
    if room:
        g["photo"], g["shape"] = node("LoadImage", image=room[0]), node("LoadImage", image=room[1])
        g["found"]["inputs"].update(photo=["photo", 0], shape=["shape", 0], photo_cam=json.dumps(room[2]))
    if empty:
        known(g)
    if man:
        measured(g, seed)
    return g


def depth(image, cam, turn):
    """The surface of a view of a room, whose camera in it is known."""
    wide = math.degrees(2 * math.atan(18 / cam["lens"]))
    return {
        "frame": node("LoadImage", image=image),
        "depth": node("LoadMoGeModel", model_name=MODELS["depth"]),
        "space": node("MoGeInference", moge_model=["depth", 0], image=["frame", 0], resolution_level=9, fov_x_degrees=wide, batch_size=1,
                      force_projection=True, apply_mask=True, refine_steps=3),
        "found": node("AnyStudioDepth", space=["space", 0], cam=json.dumps(cam), turn=turn),
    }


MADE = ("<image1> shows the sides of one empty room, cut out and laid flat on a table: in the middle row its four walls, above them its ceiling, below them its floor. Some parts are only a blur of even colour. "
        "<image2> is a photo of the same room. What is the room made of? Take the shades from <image1>, where the light is better. Answer with this text and nothing else. Put a few words in place of each bracket:\n"
        "The walls are [exact shade, material, pattern]. Along the upper edge of the walls runs [exact shade and kind of moulding or beam, or the word nothing]. "
        "Along the lower edge of the walls runs [exact shade and kind of skirting board, or the word nothing]. The floor is [exact shade, material, and the pattern in which its pieces are laid]. The ceiling, which the photo may show only in part, is [exact shade and material in the upper sheet of <image1>, and the number and shade of the dark beams that cross it there, or the word bare].")
MATERIALS = ("<image1> shows the sides of one room, cut out and laid flat: in the middle row its walls, above them its ceiling, below them its floor. <image2> is a photo of the same room. What are its surfaces made of? "
             "Answer with this text and nothing else. Put a few words in place of each bracket: the shade, the material and the fine texture of that material, as a maker of film sets names them. Nothing about the light, no numbers, no directions, and no beams, windows or pictures.\n"
             "The walls are [shade, material, fine texture]. The mouldings are [shade, material, fine texture]. The floor is [shade, material, fine texture]. The ceiling is [shade, material, fine texture].")
GROUND = ("<image1> is a picture that goes all around an open place. <image2> is a photo of the same place. What is the ground made of, where people walk? Answer with one sentence of six to ten words, and nothing else. "
          "It has the form of this one about a wall: The wall is red bricks with rough faces and white joints. Nothing about the light, and nothing that stands or lies on it. Begin with: The ground is")
OUTSIDE = ("A view of an open place, a little blurred, perhaps with a grey dummy in it. Answer with exactly two lines and nothing else.\nWater: yes or no. Yes only for a sea, a lake or a river, not for a fountain.\n"
           "Things: the buildings, boats, trees, rocks, hills, posts and other clear things that you are sure of, from left to right, also those that are cut off by the edge of the picture: each in one to three words without any colour, "
           "separated by commas, or none. Leave out the dummy, what lies flat, and all that is only a smear.")
STANDING = ("A view of a room with a grey dummy in it. Which things stand in the room and are on its walls, from left to right, also those that are cut off by the edge of the picture? Answer with one line: what each thing is, in one to three words without any colour, "
            "separated by commas. Windows, doors and radiators count too. Leave out the dummy, the walls, the floor, the ceiling and beams.")
UNWRAPPED = ("<image1> is a rough draft: the sides of an empty room as six flat sheets of paper that lie apart on a plain dark grey table. The four in the middle row are the walls of the room: left wall, far wall, right wall, back wall. "
             "The upper sheet is the ceiling, the lower sheet is the floor, each seen exactly from the front. Paint this same picture clean and finished. Keep the layout exactly: every sheet stays at exactly the same place and exactly as large as in <image1>, "
             "with straight sharp edges and without any margin, and the dark grey between and around them stays plain and empty, without light or shadow. It is not a view into a room: no perspective anywhere. {made} "
             "Every wall is one clean surface, the same on all four walls and from edge to edge, also where the draft is only blurred. What runs along the upper and the lower edge of the walls runs dead straight and equally high along all four walls. "
             "Every window, every door and every picture that the draft shows on a wall is painted there too, and stays at exactly the same place and exactly as large as in <image1>, whole, with straight upright and level edges. A bare wall stays bare. What is seen through the glass of a window stays as it is. Nothing is added. "
             "The floor and the ceiling have the same flat pattern from edge to edge. Beams that the draft shows on the ceiling are painted there, dead straight and all the way from edge to edge. The floor is bare: a rug and everything else that lies there is gone. The light is bright, soft and the same everywhere: every shadow, stain, reflection and patch of sunlight of the draft is gone. "
             "The same colours and the same art style as in <image1>. Nobody, no text.")


def room(pictures, known, seed):
    """The panorama of a room with corners. Its sides are cut out of its pictures, laid out apart from each other and painted together, once; then the gaps between them are taken out. In a long room the LoRA for flat prints paints them, which keeps every side where it is.
    pictures: the photo first. known: the size of the room, and the camera of each picture."""
    g = _qwen(["words", 0], 1, ["image1", 1], ["image1", 2], seed)
    _unwrapped(g, pictures, known, think(MADE, 200), UNWRAPPED, "{made}")
    g["text"]["inputs"]["resolution"] = 0  # the sheet as it is
    g["made"]["inputs"].update({"images.image1": ["image1", 0], "images.image2": ["picture1", 0]})
    if sides.thin(known["box"]):
        g["flat"] = node("LoraLoaderModelOnly", model=["fast", 0], lora_name=MODELS["picture_flat"], strength_model=1.0)
        g["cache"]["inputs"]["model"] = ["flat", 0]
        g["text"]["inputs"]["prompt"] = FLAT
        del g["made"], g["words"]
    return g


FLAT = "Flat unlit planes: every sheet of <image1> as its own flat print, seen exactly from the front, without depth, without shadow, without light."


def any_room(pictures, known, seed):
    """The panorama of a room with any number of walls, of which only the size is known. Its corners are found in its pictures, which MoGe measures. Then a LoRA that was trained for it paints its sides as flat prints, once.
    A room that turns out to have four walls is painted like a box."""
    g = _qwen(["say", 0], 0, ["found", 1], ["found", 2], seed)
    g["flat"] = node("LoraLoaderModelOnly", model=["fast", 0], lora_name=MODELS["picture_flat"], strength_model=1.0)
    g["model"] = node("ComfySwitchNode", switch=["found", 4], on_false=["fast", 0], on_true=["flat", 0])
    g["cache"]["inputs"]["model"] = ["model", 0]
    g["depth"] = node("LoadMoGeModel", model_name=MODELS["depth"])
    g["found"] = node("AnyStudioCorners", room=json.dumps(known))
    for k, (image, view) in enumerate(zip(pictures, known["views"]), 1):
        g[f"picture{k}"] = node("LoadImage", image=image)
        g[f"space{k}"] = node("MoGeInference", moge_model=["depth", 0], image=[f"picture{k}", 0], resolution_level=9, fov_x_degrees=math.degrees(2 * math.atan(18 / view["cam"]["lens"])), batch_size=1,
                              force_projection=True, apply_mask=True, refine_steps=3)
        g["found"]["inputs"].update({f"picture{k}": [f"picture{k}", 0], f"space{k}": [f"space{k}", 0]})
    g["made"] = think(MADE, 200)
    g["made"]["inputs"].update({"images.image1": ["found", 0], "images.image2": ["picture1", 0]})
    g["words"] = node("StringReplace", string=UNWRAPPED, find="{made}", replace=["made", 0])
    g["say"] = node("ComfySwitchNode", switch=["found", 4], on_false=["words", 0], on_true=FLAT)
    g["text"]["inputs"].update({"resolution": 0, "images.image_1": ["found", 0]})
    g["whole"] = node("AnyStudioWrap", sheet=g.pop("result"), room=["found", 3])
    return g


AROUND = ("These pictures show parts of one open place, the first one what is ahead of the camera. The place goes on all around the camera. Answer with one sentence of at most forty words in this form, and nothing else: "
          "A [kind of place] with [the ground, its colour and material], on both sides [what most likely closes it off there, or open water or land], behind the camera [what is most likely there], under [the sky and its light], in [the art style, or photo] style. "
          "Only the surroundings: no single thing that stands in the pictures, like a tower, a boat, a tree, a rock, a sign or a fountain, and no people.")  # a thing that is named is painted again, or the whole photo larger
UNDER = ("What is the ground right in front of the camera made of, in the middle of the lower edge of this picture? Answer with its material, its colour and its pattern in at most ten words, "
         "like: reddish brown bricks in a herringbone pattern. Nothing else.")
ALONE = ("Which large things stand in these pictures on their own, like a tree, a tower, a boat, a rock, a sign or a fountain? Answer with their names only, one or two words each, each name once, without colours, separated by commas, at most five, the largest first, or none. "
         "Not the ground, not the sky, not small things, and not what closes the place off in the distance, like houses, water or a wood. Nothing else.")
SIZE = ("Do high walls, houses or cliffs stand close to the camera on both sides of this picture, like in an alley, a narrow street or a gorge? Answer with one of these two sentences, word for word, and nothing else.\n"
        "If yes: It is a narrow place: the same high walls stand close on both sides of the camera, go on past it without a gap, and the way between them goes on behind the camera just as narrow.\n"
        "If no: It is a wide open place: the ground reaches far out on every side, and what closes it off is everywhere as far away as in the image, small and low at the horizon.")  # or houses stand right behind the camera, much nearer than the place is large
ALL_AROUND = ("Fill the green spaces according to the image. Outpaint as a seamless 360 equirectangular panorama (2:1). Keep the horizon level. Match left and right edges. "  # the words the LoRA was trained with
              "{around} These things stay exactly where they are and as small as they are: {alone}. "
              "{size} "
              "The sky overhead fills the whole upper part and the ground fills the whole lower part, up to the edges. No green is left at the top and at the bottom.")  # without this some seeds leave it there


def _unwrapped(g, pictures, known, asked, words, find):
    """The draft of a place, cut out of its pictures, is painted once and put together again. The vision model fills in what the place is made of."""
    for k, image in enumerate(pictures, 1):
        g[f"picture{k}"] = node("LoadImage", image=image)
    g["image1"] = node("AnyStudioUnwrap", picture=["picture1", 0], room=json.dumps(known), **{f"view{k}": [f"picture{k}", 0] for k in range(2, len(pictures) + 1)})
    g["made"] = asked
    g["words"] = node("StringReplace", string=words, find=find, replace=["made", 0])
    g["whole"] = node("AnyStudioWrap", sheet=g.pop("result"), room=["image1", 3])


def around(pictures, known, seed):
    """The panorama of an open place, painted by MiniMax H3 Image in one go. A LoRA that was trained for it paints the first half of the steps, where everything finds its place. What is there twice at both ends is made the same at every step."""
    g = _h3image("", 1, sphere.WIDE + 2 * sphere.MORE, sphere.WIDE // 2, seed)
    _unwrapped(g, pictures, known, think(AROUND, 120), ALL_AROUND, "{around}")
    g["whole"]["inputs"]["draft"] = ["image1", 0]
    g["reader"] = node("CLIPLoader", clip_name=MODELS["picture_clip"], type="qwen_image", device="default")
    g["made"]["inputs"].update({"clip": ["reader", 0], **{f"images.image{k}": [f"picture{k}", 0] for k in range(1, len(pictures) + 1)}})
    words = ["words", 0]
    for name, question, length in ("alone", ALONE, 40), ("size", SIZE, 60):
        g[name] = {**g["made"], "inputs": {**g["made"]["inputs"], "prompt": question, "max_length": length}}
        g[f"with_{name}"] = node("StringReplace", string=words, find=f"{{{name}}}", replace=[name, 0])
        words = [f"with_{name}", 0]
    g["text"]["inputs"]["prompt"] = words
    g["around"] = node("LoraLoaderModelOnly", model=["unet", 0], lora_name=MODELS["h3_around"], strength_model=1.0)
    g["first"], g["rest"] = (node("AnyStudioEnds", model=[model, 0], share=sphere.SHARE) for model in ("around", "unet"))
    half = {**g.pop("sample")["inputs"], "sampler_name": "euler_ancestral"}
    half["noise_seed"] = half.pop("seed")
    del half["denoise"]
    g["begin"] = node("KSamplerAdvanced", **{**half, "model": ["first", 0]}, add_noise="enable", start_at_step=0, end_at_step=3, return_with_leftover_noise="enable")
    g["sample"] = node("KSamplerAdvanced", **{**half, "model": ["rest", 0], "latent_image": ["begin", 0], "noise_seed": seed + 1}, add_noise="disable", start_at_step=3, end_at_step=6, return_with_leftover_noise="disable")
    return g


def solid(image):
    """The shape of a prop from its sheet."""
    return {
        "sheet": node("LoadImage", image=image),
        "sides": node("AnyStudioSides", image=["sheet", 0]),
        "depth": node("LoadMoGeModel", model_name=MODELS["depth"]),
        "space": node("MoGeInference", moge_model=["depth", 0], image=["sides", 0], resolution_level=9, fov_x_degrees=0, batch_size=1,
                      force_projection=True, apply_mask=False, refine_steps=0),
        "found": node("AnyStudioSolid", image=["sheet", 0], space=["space", 0]),
    }


ALIKE = 8  # things with the same name


def outlines(image, props):
    """Which spots of the photo of a place show which of its props."""
    g = {
        "photo": node("LoadImage", image=image),
        "sam": node("CheckpointLoaderSimple", ckpt_name=MODELS["outlines"]),
        "found": node("AnyStudioOutlines", image=["photo", 0], props=json.dumps(props)),
    }
    for k, word in enumerate(seat.asked(props), 1):
        g[f"word{k}"] = node("CLIPTextEncode", clip=["sam", 1], text=f"{word}:{ALIKE}")
        g[f"seen{k}"] = node("SAM3_Detect", model=["sam", 0], image=["photo", 0], conditioning=[f"word{k}", 0], threshold=.3, refine_iterations=2, individual_masks=True)
        g["found"]["inputs"][f"masks{k}"] = [f"seen{k}", 0]
    return g


def body(image):
    """The mannequin of a character from the sheet."""
    return {
        "sheet": node("LoadImage", image=image),
        "views": node("AnyStudioViews", image=["sheet", 0]),
        "body": node("SAM3DBody_Loader", model_file=MODELS["body"]),
        "pose": node("SAM3DBody_Predict", sam3d_body_model=["body", 0], image=["views", 0], run_hand_refinement=False, fov=20.0, batch_size=8),
        "found": node("AnyStudioBody", sam3d_body_model=["body", 0], pose=["pose", 0]),
    }
