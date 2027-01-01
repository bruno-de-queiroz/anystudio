"""What the AnyStudio Picture and Clip nodes share: the model files, the LoRA and face knobs, the links to parts outside a node, and the messages for missing files.
Nothing here touches ComfyUI. A part that comes from outside is an Outside link, and `have` is the set of model and LoRA files that are there."""
import json
import math
from typing import Callable, NamedTuple

FPS = 24
MODELS = {
    "picture": "qwen_image_2.1_int8_convrot.safetensors",
    "picture_fast": "p_q_image_2.1_5_steps_v0.1_comfyui_bf16.safetensors",
    "picture_fine": "p_q_image_2.1_8_steps_v0.1_comfyui_bf16.safetensors",
    "picture_flat": "anystudio_flat_planes_qwen_image_2.1_bf16.safetensors",
    "outlines": "sam3.1_multiplex_fp16.safetensors",
    "picture_control": "Qwen-Image-2.1-Fun-Controlnet-Union.safetensors",
    "picture_clip": "qwen3vl_8b_int8_convrot.safetensors",
    "picture_vae": "qwen_image_2.1_vae_bf16.safetensors",
    "klein": "flux3-image-klein-int8-convrot.safetensors",
    "klein_fast": "Flux-3-Klein-turbo-pdd-4_8-steps-comfy.safetensors",
    "klein_clip": "qwen3vl_4b_bf16.safetensors",
    "klein_vae": "flux2-vae.safetensors",
    "pimage": "p-image-oss_lora_bf16.safetensors",
    "pimage_clip": "p-image-oss_text_encoder_int8_convrot.safetensors",
    "pimage_vae": "p-image-oss_vae_int8_convrot.safetensors",
    "h3_image": "minimax_h3_image_pruned_int8_convrot.safetensors",
    "h3_around": "minimax_h3_image_360_erp_outpaint_lora_v1.safetensors",
    "h3_image_vae": "minimax_h3_image_vae_fp16.safetensors",
    "h3_frames": "minimax_h3_fl2va_pruned_int8_convrot.safetensors",
    "h3_refs": "minimax_h3_ref2va_pruned_int8_convrot.safetensors",
    "h3_clip": "qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors",
    "h3_refs_fast": "minimax_h3_ref2v_turbo_4step_v0.1_comfyui_bf16.safetensors",
    "h3_control": "minimax_h3_fun_controlnet_union_2.0_pruned_int8_convrot.safetensors",
    "h3_vae": "minimax_h3_video_vae_int8_convrot.safetensors",
    "body": "sam_3d_body_dinov3_int8_convrot.safetensors",
    "depth": "moge_3_vitg_fp16.safetensors",
    "h3_audio_vae": "minimax_h3_audio_vae_fp32.safetensors",
}
SPEED = "speed"  # the role of a LoRA that makes few steps possible
PEOPLE = 8  # people that are painted into a place, each with look, lines and body
FACES = 6  # face1 to face6: the people whose small faces are painted again


def node(kind, **inputs):
    return {"class_type": kind, "inputs": inputs}


class Outside(list):
    """A link to a part outside the node. It keeps its id, also when a part inside has the same one."""


class Lora(NamedTuple):
    file: str
    role: str  # speed, view or model
    fills: tuple  # the files that do the same job: naming one of them replaces this one


class Model(NamedTuple):
    paint: Callable  # (job, have) -> workflow with a "result" link
    poses: bool  # its ControlNet follows drawn poses
    place: bool  # it keeps a finished place
    view: bool  # it paints a place from another camera
    naming: Callable  # how it was taught to call the pictures
    steps: tuple  # with and without its speed LoRA


def expand(g, result, prefix):
    """The workflow with ids that are unique in the whole job, and the same in every run: they start with the id of the node.
    result: one link, or a tuple of links, one for each output of the node."""
    at = lambda v: list(v) if isinstance(v, Outside) else [prefix + v[0], v[1]] if isinstance(v, list) else v
    out = tuple(at(r) for r in result) if isinstance(result, tuple) else at(result)
    return {prefix + k: {**n, "inputs": {i: at(v) for i, v in n["inputs"].items()}} for k, n in g.items()}, out


# about how many seconds a step takes, for the progress bar. What is not here takes hardly any
SECONDS = {"AnyStudioText": .6, "CLIPTextEncode": 1, "TextGenerateV2": 1.7, "SAM3DBody_Predict": 1, "VAEDecode": .5, "VAEEncode": .5, "MiniMaxH3AddGuide": 1, "AnyStudioFaces": 3, "LoadMoGeModel": 4, "MoGeInference": 1, "AnyStudioCorners": 9}
# and for a million pixels of all its frames together, when it is a clip
CLIP_SECONDS = {"MiniMaxH3ReferenceToVideo": .2, "MiniMaxH3ImageToVideo": .2, "SAM3DBody_Predict": .07, "VAEDecode": .07, "VAEEncode": .07}


def costs(g, step=1):
    """{id: seconds} of the parts that take time. A clip takes longer the bigger and longer it is, a picture is always about the same.
    step: seconds of one step of a sampler."""
    def near(name, kinds):
        """The inputs of the nearest part of one of these kinds that this part is made from."""
        todo, seen = [name], set()
        for at in todo:
            if at in seen or at not in g:
                continue
            seen.add(at)
            if g[at]["class_type"] in kinds:
                return g[at]["inputs"]
            todo += [v[0] for v in g[at]["inputs"].values() if isinstance(v, list)]
        return {}

    out = {}
    for name, n in g.items():
        kind, video = n["class_type"], near(name, ("MiniMaxH3ReferenceToVideo", "MiniMaxH3ImageToVideo"))
        size = video["width"] * video["height"] * video["length"] / 1e6 if video else 0
        if kind in ("KSampler", "SamplerCustomAdvanced"):
            at = near(name, ("KSampler", "BasicScheduler", "ManualSigmas", "Flux3PDDLoader"))
            count = int(at["steps"]) if "steps" in at else at["sigmas"].count(",")
            out[name] = step * count * max(1, size ** 1.5 * .01)  # a big clip takes more than its share
        elif kind == "KSamplerAdvanced":
            out[name] = step * (n["inputs"]["end_at_step"] - n["inputs"]["start_at_step"])
        elif kind in SECONDS or kind in CLIP_SECONDS:
            out[name] = max(SECONDS.get(kind, 0), size * CLIP_SECONDS.get(kind, 0))
    return out


def timed(g):
    """A workflow without a node of AnyStudio's that tells its steps: the app reads here how long each part takes. ComfyUI leaves _meta alone."""
    seconds = costs(g, .35)
    return {k: {**n, "_meta": {"seconds": seconds[k]}} if k in seconds else n for k, n in g.items()}


def read_loras(text):
    """[(file, on, strength)] from the JSON of the knob. The same for every node that has LoRAs."""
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


def read_people(text):
    """[((x, y, width, height), words, without, strength)] from the JSON of the knob, in the order in which they are painted.
    without: the words without the look on the face, and strength: how far the picture goes from these to words."""
    like = 'It looks like [{"at": [600, 200, 300, 560], "words": "Add the person from <image2> to <image1>. {pose}"}]'
    if not str(text or "").strip():
        return []
    try:
        items = json.loads(text)
        out = [(tuple(int(v) for v in item["at"]), str(item["words"]), str(item.get("without") or ""), float(item.get("strength", 1))) for item in items]
    except (ValueError, KeyError, TypeError):
        raise ValueError(f"people could not be read. {like}") from None
    if len(out) > PEOPLE or any(len(at) != 4 or min(at) < 0 or min(at[2:]) < 1 for at, *_ in out):
        raise ValueError(f"people must be a list of at most {PEOPLE}, each with a part of the picture. {like}")
    if any(not 0 <= strength <= 10 for *_, strength in out):
        raise ValueError(f"The strength of a look goes from 0 to 10. {like}")
    return out


def applied(loras, have, mine, foreign=()):
    """[(id, file, strength, role)] of the LoRAs that are on and there. `mine` are the usual ones of the node: one that the list does not name keeps its place; on: false switches it off.
    The id is fixed for the usual ones, so ComfyUI keeps the models when only the seed or the prompt changes."""
    named = {name for name, _, _ in loras}
    listed = [(name, on, strength) for name, on, strength in loras if name not in foreign]
    out, ids, n = [], set(), 0
    for file, on, strength in [(u.file, True, 1.0) for u in mine if not named & set(u.fills)] + listed:
        if not on or file not in have:
            continue
        own = next((u for u in mine if file in u.fills), None)
        key = own and "fast"
        if not key or key in ids:
            n += 1
            key = f"lora{n}"
        ids.add(key)
        out.append((key, file, strength, own.role if own else ""))
    return out


def chain(g, loras):
    """The LoRAs one after the other on the model. Gives the end of the chain."""
    last = ["quick" if "quick" in g else "unet", 0]
    for key, file, strength, _ in loras:
        if file == MODELS["klein_fast"]:  # this one has a loader of its own, which also gives the sigmas
            g[key] = node("Flux3PDDLoader", model=last, pdd_name=file, steps="8", lora_strength=strength)
        else:
            g[key] = node("LoraLoaderModelOnly", model=last, lora_name=file, strength_model=strength)
        last = [key, 0]
    return last


def speed_lora(loras):
    """The key and the file of the speed LoRA that is on, or None."""
    return next(((key, file) for key, file, _, role in loras if role == SPEED), None)


def needs(g, have, who="The picture"):
    """A missing model says which file it needs."""
    loaders = {"UNETLoader": ("unet_name", "diffusion_models"), "CLIPLoader": ("clip_name", "text_encoders"), "VAELoader": ("vae_name", "vae"), "ModelPatchLoader": ("name", "model_patches")}
    for n in g.values():
        if isinstance(n, dict) and n["class_type"] in loaders:
            key, folder = loaders[n["class_type"]]
            if n["inputs"][key] not in have:
                raise ValueError(f"{who} needs {n['inputs'][key]}. Put it in ComfyUI/models/{folder}.")
