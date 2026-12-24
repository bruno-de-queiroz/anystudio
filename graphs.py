"""The ComfyUI workflows the storyboard runs. Plain dictionaries in API format, local models only."""
import json
import math
import re

FPS = 24
MODELS = {
    "picture": "qwen_image_2.1_int8_convrot.safetensors",
    "picture_fast": "p_q_image_2.1_5_steps_v0.1_comfyui_bf16.safetensors",
    "picture_fine": "p_q_image_2.1_8_steps_v0.1_comfyui_bf16.safetensors",
    "picture_control": "Qwen-Image-2.1-Fun-Controlnet-Union.safetensors",
    "angle": "QI2.1_AnyAngle.safetensors",
    "picture_clip": "qwen3vl_8b_int8_convrot.safetensors",
    "picture_vae": "qwen_image_2.1_vae_bf16.safetensors",
    "klein": "flux3-image-klein-int8-convrot.safetensors",
    "klein_fast": "Flux-3-Klein-turbo-pdd-4_8-steps-comfy.safetensors",
    "klein_clip": "qwen3vl_4b_bf16.safetensors",
    "klein_vae": "flux2-vae.safetensors",
    "pimage": "p-image-oss_lora_bf16.safetensors",
    "pimage_clip": "p-image-oss_text_encoder_int8_convrot.safetensors",
    "pimage_vae": "p-image-oss_vae_int8_convrot.safetensors",
    "h3_frames": "minimax_h3_fl2va_pruned_int8_convrot.safetensors",
    "h3_refs": "minimax_h3_ref2va_pruned_int8_convrot.safetensors",
    "h3_clip": "qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors",
    "h3_refs_fast": "minimax_h3_ref2v_turbo_4step_v0.1_comfyui_bf16.safetensors",
    "h3_control": "minimax_h3_fun_controlnet_union_2.0_pruned_int8_convrot.safetensors",
    "h3_vae": "minimax_h3_video_vae_int8_convrot.safetensors",
    "body": "sam_3d_body_dinov3_int8_convrot.safetensors",
    "depth": "moge_2_vitl_normal_fp16.safetensors",
    "h3_audio_vae": "minimax_h3_audio_vae_fp32.safetensors",
}


def node(kind, **inputs):
    return {"class_type": kind, "inputs": inputs}


def h3_length(seconds):
    """H3 only makes 17k + 5 frames. Round up; the film trims the extra."""
    n = max(5, round(seconds * FPS))
    while n % 17 != 5:
        n += 1
    return n


def picture(prompt, images, width, height, seed, prefix, model="qwen", fine=False, finish="", pose=False):
    """The app writes <image1>, <image2>... in its prompts; each model gets them the way it was trained on.
    pose: the last image is a skeleton in the size of the picture. fine: Qwen takes 8 steps instead of 5, for skin and hair. finish: what Qwen changes in the finished picture (<image1>).
    MiniMax H3 keeps shapes right but makes everything look new and smooth, and Qwen adds real surfaces without moving anything."""
    g = PICTURE[model][1](prompt, len(images), width, height, seed)
    last = g.pop("result")
    if pose and model == "klein" and "refs" in g:
        # Klein puts things where the reference has them, so the skeleton has to be as big as the picture
        g["refs"]["inputs"]["resolution.megapixels"] = round(max(1, width * height / 1024 ** 2), 3)
    if fine and model == "qwen":
        _fine(g)
    if finish:
        more = _fine(_qwen(finish, 1, width, height, seed))
        end = more.pop("result")
        more["text"]["inputs"]["images.image_1"] = last
        inside = lambda v: [f"finish_{v[0]}", v[1]] if isinstance(v, list) and v[0] in more and v is not last else v
        g.update({f"finish_{k}": {**n, "inputs": {i: inside(v) for i, v in n["inputs"].items()}} for k, n in more.items()})
        last = [f"finish_{end[0]}", end[1]]
    g["save"] = node("SaveImage", images=last, filename_prefix=prefix)
    for i, name in enumerate(images, 1):
        g[f"image{i}"] = node("LoadImage", image=name)
    return g


def _named(prompt, form):
    return re.sub(r"<image(\d+)>", lambda m: form(int(m[1])), prompt)


def _qwen(prompt, count, width, height, seed):
    g = {
        "unet": node("UNETLoader", unet_name=MODELS["picture"], weight_dtype="default"),
        "fast": node("LoraLoaderModelOnly", model=["unet", 0], lora_name=MODELS["picture_fast"], strength_model=1.0),
        "cache": node("QwenImage21Cache", model=["fast", 0], device="auto", dtype="default"),
        "clip": node("CLIPLoader", clip_name=MODELS["picture_clip"], type="qwen_image", device="default"),
        "vae": node("VAELoader", vae_name=MODELS["picture_vae"]),
        "text": node("TextEncodeQwenImage21", clip=["clip", 0], vae=["vae", 0], prompt=prompt, negative_prompt="", resolution=1024),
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


# name shown in the app, workflow, model files it needs
PICTURE = {
    "qwen": ("Qwen Image 2.1", _qwen, ("picture", "picture_fast", "picture_clip", "picture_vae")),
    "klein": ("Flux 3 Klein", _klein, ("klein", "klein_fast", "klein_clip", "klein_vae")),
    "pimage": ("P-Image (MiniMax H3)", _pimage, ("h3_frames", "pimage", "pimage_clip", "pimage_vae")),
}


def room(images, width, height, seed, prefix, turned):
    """The empty place from another camera. images: how the place looks from there, with holes, and the good picture of it.
    turned: the AnyAngle LoRA is there. It wants the good picture first, whatever its model card says, or the camera does not move."""
    empty = "Everything exists only one time. The place is empty, nobody is in it. No text."
    if turned:
        text = "Change the camera angle from <image1> to <image2>. " + empty
        images = images[::-1]
    else:
        text = ("Repair <image1>, a damaged picture of a place. The camera, the framing and the position of every wall and thing stay exactly as they are. "
                "The flat grey patches are missing parts: fill them with what belongs there. Straighten bent edges, and paint torn or melted things new and whole. "
                "<image2> is a good picture of the same place from another camera: look there what each thing is, but keep the camera and the framing of <image1>. " + empty)
    g = picture(text, images, width, height, seed, prefix)
    if turned:
        g["angle"] = node("LoraLoaderModelOnly", model=["unet", 0], lora_name=MODELS["angle"], strength_model=1.0)
        g["fast"]["inputs"]["model"] = ["angle", 0]
    return g


AGAIN = "The smooth grey mannequin in <image1> must be gone: repaint it completely as a real person of skin, hair and cloth, in the same spot. "


def people(whole, groups, width, height, seed, prefix, model="qwen", blend=None):
    """Paints people into a finished empty place, one after the other. Each one gets only the part of the picture around them, and only what changed
    there is put back. Asked for everybody at once, in the whole picture, models paint the same person two or three times.
    groups: prompt, images (what they look like), figure (the posed figure on nothing, laid over that part), size of the painted part, part (left, top, right, bottom), box (where they are in that part, 0..1).
    blend: words for a last look at the whole picture, by Qwen, that gives everybody the light of the place, a shadow and a living body. Only the people and their shadows are taken from it."""
    g = {"whole": node("LoadImage", image=whole), "fit": node("ImageScale", image=["whole", 0], upscale_method="lanczos", width=width, height=height, crop="center")}
    last, first = ["fit", 0], None
    for k, p in enumerate(groups):
        w, h = p["size"]
        one = PICTURE[model][1](p["prompt"], len(p["images"]) + 1, w, h, seed + k)
        first = first or one
        same = set()  # the model files and the like are loaded once for everybody
        while True:
            more = {n for n, x in one.items() if n not in same and n != "result" and x == first.get(n)
                    and all(v[0] in same for v in x["inputs"].values() if isinstance(v, list))}
            if not more:
                break
            same |= more
        name = lambda n: n if not k or n in same else f"{n}_{k}"
        done = one.pop("result")
        raw = dict(one)
        for i, picture_of in enumerate(p["images"], 2):
            one[f"image{i}"] = node("LoadImage", image=picture_of)
        one["image1"] = node("AnyStudioPart", image=last, width=w, height=h, **dict(zip(("left", "top", "right", "bottom"), p["part"])))
        if p.get("figure"):
            g[name("figure")] = node("LoadImage", image=p["figure"])
            one["image1"]["inputs"].update(figure=[name("figure"), 0], around=[name("figure"), 1])
        for n, x in one.items():
            if n != "image1":
                x = {**x, "inputs": {i: [name(v[0]), v[1]] if isinstance(v, list) else v for i, v in x["inputs"].items()}}
            g[name(n)] = x
        g[name("paste")] = node("AnyStudioPaste", image=last, painted=[name(done[0]), done[1]], box=",".join(f"{v:.3f}" for v in p["box"]),
                                **dict(zip(("left", "top", "right", "bottom"), p["part"])))
        if p.get("figure"):
            g[name("paste")]["inputs"].update(figure=[name("figure"), 0], around=[name("figure"), 1])
            for t, more in enumerate(("again", "again2"), 1):  # run only when the figure was left standing in the try before
                two = PICTURE[model][1](AGAIN + p["prompt"], len(p["images"]) + 1, w, h, seed + k + 1000 * t)
                end = two.pop("result")
                as_before = {n for n in two if two[n] == raw[n]}
                kept = lambda n: n in as_before or n not in two  # the pictures come from outside the recipe
                while new := {n for n in as_before if any(isinstance(v, list) and not kept(v[0]) for v in two[n]["inputs"].values())}:
                    as_before -= new  # what comes after something new is new too
                now = lambda n: name(n) if kept(n) else f"{name(n)}_{more}"
                for n, x in two.items():
                    if n not in as_before:
                        g[now(n)] = {**x, "inputs": {i: [now(v[0]), v[1]] if isinstance(v, list) else v for i, v in x["inputs"].items()}}
                g[name("paste")]["inputs"][more] = [now(end[0]), end[1]]
        last = [name("paste"), 0]
    if blend:
        two, boxes, same = _qwen(blend["prompt"], len(blend.get("images", [])) + 1, width, height, seed + 500), [], set()
        done = two.pop("result")
        while more := {n for n, x in two.items() if n not in same and x == g.get(n) and all(v[0] in same for v in x["inputs"].values() if isinstance(v, list))}:
            same |= more
        name = lambda n: n if n in same else f"{n}_blend"
        for n, x in two.items():
            g[name(n)] = {**x, "inputs": {i: [name(v[0]), v[1]] if isinstance(v, list) else v for i, v in x["inputs"].items()}}
        g["image1_blend"] = node("ImageScale", image=last, upscale_method="lanczos", width=width, height=height, crop="disabled")
        for i, picture_of in enumerate(blend.get("images", []), 2):
            g[f"image{i}_blend"] = node("LoadImage", image=picture_of)
        for p in groups:
            l, t, r, b = p["part"]
            boxes.append(",".join(f"{v:.4f}" for v in ((l + p["box"][0] * (r - l)) / width, (t + p["box"][1] * (b - t)) / height, (l + p["box"][2] * (r - l)) / width, (t + p["box"][3] * (b - t)) / height)))
        g["settle"] = node("AnyStudioSettle", image=["fit", 0], painted=[name(done[0]), done[1]], boxes=";".join(boxes))
        last = ["settle", 0]
    g["save"] = node("SaveImage", images=last, filename_prefix=prefix)
    return g


def guided(whole, prompt, images, poses, spots, width, height, seed, prefix):
    """The place with everybody in it, in one pass of Qwen with its ControlNet. No word tells a pose, and nothing is cut out or laid in.
    images: the people, things and samples, the last one is the map: the skeletons on black, and the things where they are. poses: the skeletons alone, for the ControlNet.
    spots: white where something new belongs, black where the place stays, also where a table is in front of somebody.
    Each half alone fails: without the map the ControlNet puts people in the right spot but leaves their arms down, without the ControlNet the place changes and lines are painted on people."""
    g = _fine(_qwen(prompt, len(images), width, height, seed))
    last = g.pop("result")
    g["whole"] = node("LoadImage", image=whole)
    g["place"] = node("ImageScale", image=["whole", 0], upscale_method="lanczos", width=width, height=height, crop="center")
    g["poses"], g["spots"] = node("LoadImage", image=poses), node("LoadImage", image=spots)
    g["new"] = node("ImageToMask", image=["spots", 0], channel="red")
    g["patch"] = node("ModelPatchLoader", name=MODELS["picture_control"])
    g["control"] = node("ZImageFunControlnet", model=["fast", 0], model_patch=["patch", 0], vae=["vae", 0], image=["poses", 0], inpaint_image=["place", 0], mask=["new", 0],
                        strength=1.0, start_percent=0.0, end_percent=1.0)
    g["cache"]["inputs"]["model"] = ["control", 0]
    g["save"] = node("SaveImage", images=last, filename_prefix=prefix)
    for i, name in enumerate(images, 1):
        g[f"image{i}"] = node("LoadImage", image=name)
    return g


def together(whole, prompt, images, width, height, seed, prefix, model="pimage", things=None, figure=None, after=None):
    """Everybody at once, in one look at the whole place. MiniMax H3 can do that: light, shadows and what hides whom come out right by themselves.
    All three are pictures on nothing, as big as the place. things: props laid into it before. figure: the posed figures. after: things so small that they would melt when the picture is painted."""
    full = dict(width=width, height=height, left=0, top=0, right=width, bottom=height)
    g = {"whole": node("LoadImage", image=whole), "fit": node("ImageScale", image=["whole", 0], upscale_method="lanczos", width=width, height=height, crop="center")}
    last = ["fit", 0]

    def lay(name, file):
        nonlocal last
        g[name] = node("LoadImage", image=file)
        g[f"with_{name}"] = node("AnyStudioPart", image=last, figure=[name, 0], around=[name, 1], **full)
        last = [f"with_{name}", 0]

    if things:
        lay("things", things)
    place = last
    if figure:
        lay("figure", figure)
    if figure or things:
        guide = last
        one = PICTURE[model][1](prompt, len(images) + 1, width, height, seed)
        last = one.pop("result")
        g.update(one)
        g["image1"] = node("ImageScale", image=guide, upscale_method="lanczos", width=width, height=height, crop="disabled")
        for i, picture_of in enumerate(images, 2):
            g[f"image{i}"] = node("LoadImage", image=picture_of)
        if figure:
            g["best"] = node("AnyStudioBest", image=place, painted=last, figure=["figure", 0], around=["figure", 1])
            for t, more in enumerate(("again", "again2"), 1):  # run only when a figure was left standing in the try before
                g[f"noise_{more}"] = node("RandomNoise", noise_seed=seed + 1000 * t)
                for n in ("sample", "decode", "small"):
                    g[f"{n}_{more}"] = {**one[n], "inputs": dict(one[n]["inputs"])}
                g[f"sample_{more}"]["inputs"]["noise"] = [f"noise_{more}", 0]
                g[f"decode_{more}"]["inputs"]["samples"] = [f"sample_{more}", 0]
                g[f"small_{more}"]["inputs"]["image"] = [f"decode_{more}", 0]
                g["best"]["inputs"][more] = [f"small_{more}", 0]
            last = ["best", 0]
    if after:
        lay("after", after)
    g["save"] = node("SaveImage", images=last, filename_prefix=prefix)
    return g


POSED = ("h3_refs", "h3_refs_fast", "h3_control", "h3_clip", "h3_vae")
POSED_FRAME = 19  # of 22: everybody holds the pose, and the end of a clip is a little worse


def posed(whole, prompt, images, skeleton, width, height, seed, prefix, things=None, after=None):
    """Everybody at once with MiniMax H3 and its pose ControlNet: 22 frames in which the people only settle into their pose, and one of them is the picture.
    prompt: in the form H3 knows from its training, <image1> is the place. skeleton: see skeleton.py. The control ends early, so H3 paints skin and cloth on its own;
    much stronger than this, or up to the last step, burns the skin."""
    full = dict(width=width, height=height, left=0, top=0, right=width, bottom=height)
    g = {
        "whole": node("LoadImage", image=whole),
        "image1": node("ImageScale", image=["whole", 0], upscale_method="lanczos", width=width, height=height, crop="center"),
        "unet": node("UNETLoader", unet_name=MODELS["h3_refs"], weight_dtype="default"),
        "fast": node("LoraLoaderModelOnly", model=["unet", 0], lora_name=MODELS["h3_refs_fast"], strength_model=1.0),
        "shift": node("MiniMaxH3SigmaShift", model=["fast", 0], shift_video=12.0, shift_audio=3.0),
        "clip": node("CLIPLoader", clip_name=MODELS["h3_clip"], type="minimax", device="default"),
        "vae": node("VAELoader", vae_name=MODELS["h3_vae"]),
        "patch": node("ModelPatchLoader", name=MODELS["h3_control"]),
        "skeleton": node("AnyStudioSkeleton", people=skeleton, width=width, height=height),
        "control": node("MiniMaxH3FunControlNetApply", model=["shift", 0], model_patch=["patch", 0], vae=["vae", 0], strength=1.2, start_percent=0.0, end_percent=.6, control_video=["skeleton", 0]),
        "text": node("MiniMaxH3ReferenceToVideo", clip=["clip", 0], vae=["vae", 0], prompt=_named(prompt, lambda n: f"<Picture {n}>"), width=width, height=height, length=22, ref_image_size="match"),
        "noise": node("RandomNoise", noise_seed=seed),
        "sampler": node("KSamplerSelect", sampler_name="euler"),
        "sigmas": node("BasicScheduler", model=["control", 0], scheduler="simple", steps=8, denoise=1),
        "guider": node("BasicGuider", model=["control", 0], conditioning=["text", 0]),
        "sample": node("SamplerCustomAdvanced", noise=["noise", 0], guider=["guider", 0], sampler=["sampler", 0], sigmas=["sigmas", 0], latent_image=["text", 1]),
        "decode": node("VAEDecode", samples=["sample", 0], vae=["vae", 0]),
        "result": node("ImageFromBatch", image=["decode", 0], batch_index=POSED_FRAME, length=1),
    }
    last = ["result", 0]
    if things:
        g["things"] = node("LoadImage", image=things)
        g["with_things"] = node("AnyStudioPart", image=["image1", 0], figure=["things", 0], around=["things", 1], **full)
    g["text"]["inputs"]["ref_images.ref_image_0"] = ["with_things" if things else "image1", 0]
    for i, name in enumerate(images[:8], 2):
        g[f"image{i}"] = node("LoadImage", image=name)
        g["text"]["inputs"][f"ref_images.ref_image_{i - 1}"] = [f"image{i}", 0]
    if after:
        g["after"] = node("LoadImage", image=after)
        g["with_after"] = node("AnyStudioPart", image=last, figure=["after", 0], around=["after", 1], **full)
        last = ["with_after", 0]
    g["save"] = node("SaveImage", images=last, filename_prefix=prefix)
    return g


def think(question, length, seed=None):
    """The vision model answers. The same question gets the same answer, unless there is a seed: then it is another try."""
    ask = {"clip": ["clip", 0], "prompt": question, "max_length": length, "sampling_mode": "off"}
    if seed:
        ask.update({"sampling_mode": "on", **{f"sampling_mode.{k}": v for k, v in dict(temperature=1.0, top_k=64, top_p=.95, min_p=.02, repetition_penalty=1.0, presence_penalty=0.0, seed=seed).items()}})
    return {"class_type": "TextGenerateV2", "inputs": ask}


def where(question, image, marked=None, seed=None):
    """Asks the vision model where people would stand in a place, or, with a second picture in which their spots are marked, what is around them."""
    g = {
        "frame": node("LoadImage", image=image),
        "clip": node("CLIPLoader", clip_name=MODELS["picture_clip"], type="qwen_image", device="default"),
        "ask": think(question, 700, seed),
        "said": node("AnyStudioSaid", answer=["ask", 0]),
    }
    g["ask"]["inputs"]["images.image1"] = ["frame", 0]
    if marked:
        g["marked"] = node("LoadImage", image=marked)
        g["ask"]["inputs"]["images.image2"] = ["marked", 0]
    return g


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


CLIP_FACES = ("picture_clip", "body", "h3_refs", "h3_refs_fast", "h3_clip", "h3_vae", "h3_audio_vae")
MOMENTS = 24  # the most frames of a clip in which the people are named


def clip_faces(g, who, question, seconds, seed):
    """Paints the small faces of a finished clip again. g: the workflow that makes the clip. who: [(name, what they are, picture of the face)].
    H3 paints a square that follows the head. It starts from the clip with three quarters of noise: with more it invents another scene, with less the broken face stays."""
    last, n = g["video"]["inputs"]["images"], h3_length(seconds)
    count = min(MOMENTS, max(3, math.ceil(seconds * 2)) + 1)
    new = {
        "face_when": node("AnyStudioMoments", images=last, count=count),
        "face_clip": node("CLIPLoader", clip_name=MODELS["picture_clip"], type="qwen_image", device="default"),
        "face_way": node("AnyStudioWay", images=last, seen=["face_when", 1], names=json.dumps([name for name, _, _ in who])),
        "face_body": node("SAM3DBody_Loader", model_file=MODELS["body"]),
        "face_pose": node("SAM3DBody_Predict", sam3d_body_model=["face_body", 0], image=["face_way", 0], bboxes=["face_way", 1], run_hand_refinement=False, fov=0.0, batch_size=16),
        "face_unet": node("UNETLoader", unet_name=MODELS["h3_refs"], weight_dtype="default"),
        "face_fast": node("LoraLoaderModelOnly", model=["face_unet", 0], lora_name=MODELS["h3_refs_fast"], strength_model=1.0),
        "face_model": node("ModelAttentionBackend", model=["face_fast", 0], attention="comfy kitchen attention"),
        "face_noise": node("RandomNoise", noise_seed=seed),
        "face_sampler": node("KSamplerSelect", sampler_name="euler"),
        "face_sigmas": node("ManualSigmas", sigmas="0.75, 0.5625, 0.375, 0.1875, 0"),
    }
    for i in range(count):
        new[f"face_look{i}"] = node("ImageFromBatch", image=["face_when", 0], batch_index=i, length=1)
        new[f"face_ask{i}"] = {"class_type": "TextGenerateV2", "inputs": {"clip": ["face_clip", 0], "prompt": question, "max_length": 500, "sampling_mode": "off", "images.image1": [f"face_look{i}", 0]}}
        new["face_way"]["inputs"][f"answer{i}"] = [f"face_ask{i}", 0]
    for k, (name, what, picture_of) in enumerate(who, 1):
        text = (f"subject_definitions:\n<Subject 1> A {what}. <Picture 1> is a reference of the face.\n\n"
                "summary:\n[reference generation] One continuous close shot follows <Subject 1>.\n\n"
                "retention_analysis:\n<Subject 1> keeps exactly the face, age, hair and skin of <Picture 1>.\n\n"
                "detailed_description:\n[Shot 1] The camera follows the head of <Subject 1>, who moves naturally. The face is sharp and natural, with clear eyes, nose and mouth. "
                "The art style, light, clothes and place stay as they are. Nobody else is there and there is no text.\n\n"
                "overall_soundscape:\nQuiet room tone.\n\nnon_diegetic_music:\nN/A")
        new |= {
            f"face{k}_part": node("AnyStudioFollow", images=last, seen=["face_when", 1], found=["face_way", 2], pose=["face_pose", 0], name=name),
            f"face{k}_like": node("LoadImage", image=picture_of),
            f"face{k}_text": node("MiniMaxH3ReferenceToVideo", audio_vae=["avae", 0], ref_image_size="match", clip=["clip", 0], vae=["vae", 0], prompt=text, width=640, height=640, length=n),
            f"face{k}_start": node("VAEEncode", pixels=[f"face{k}_part", 0], vae=["vae", 0]),
            f"face{k}_split": node("LTXVSeparateAVLatent", av_latent=[f"face{k}_text", 1]),
            f"face{k}_join": node("LTXVConcatAVLatent", video_latent=[f"face{k}_start", 0], audio_latent=[f"face{k}_split", 1]),
            f"face{k}_guider": node("BasicGuider", model=["face_model", 0], conditioning=[f"face{k}_text", 0]),
            f"face{k}_sample": node("SamplerCustomAdvanced", noise=["face_noise", 0], guider=[f"face{k}_guider", 0], sampler=["face_sampler", 0], sigmas=["face_sigmas", 0], latent_image=[f"face{k}_join", 0]),
            f"face{k}_frames": node("VAEDecode", samples=[f"face{k}_sample", 0], vae=["vae", 0]),
            f"face{k}": node("AnyStudioFaces", images=[f"face{k - 1}", 0] if k > 1 else last, way=[f"face{k}_part", 1], painted=[f"face{k}_frames", 0]),
        }
        new[f"face{k}_text"]["inputs"]["ref_images.ref_image_0"] = [f"face{k}_like", 0]
    g.update(new)
    g["video"]["inputs"]["images"] = [f"face{len(who)}", 0]
    return g


def pose(text, seed):
    """A pose in words becomes joints: a picture of somebody in that pose, and the 3D body model reads it."""
    prompt = (f"Full-body photo of one person alone in an empty light grey studio with a plain floor. The pose: {text} The whole body from head to feet is in the picture with room around it, "
              "seen a little from the side at chest height. Tight plain clothes, bare arms, so both arms, both hands and both legs are clearly seen. Things the pose needs, like a seat, are plain grey boxes. No other people, no text.")
    g = picture(prompt, [], 1024, 1024, seed, "")
    g.pop("save")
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
    needs = {"klein": "Flux3PDDLoader", "pimage": "PH3ImageConditioning", "qwen": "TextEncodeQwenImage21"}
    posed = {"pimage": "MiniMaxH3FunControlNetApply" in nodes and all(MODELS[p] in have for p in POSED),
             "qwen": "ZImageFunControlnet" in nodes and all(MODELS[p] in have for p in ("picture_control", "picture_fine"))}
    return [{"id": k, "name": name, "posed": posed.get(k, False)} for k, (name, _, parts) in PICTURE.items() if needs[k] in nodes and all(MODELS[p] in have for p in parts)]


def extract(question, images, seed=None):
    """images: the frame, then the pictures of things that already have a name."""
    g = {
        "frame": node("LoadImage", image=images[0]),
        "clip": node("CLIPLoader", clip_name=MODELS["picture_clip"], type="qwen_image", device="default"),
        "ask": think(question, 1536, seed),
        "boxes": node("AnyStudioBoxes", image=["frame", 0], answer=["ask", 0]),
        "depth": node("LoadMoGeModel", model_name=MODELS["depth"]),
        "space": node("MoGeInference", moge_model=["depth", 0], image=["frame", 0], resolution_level=9, fov_x_degrees=0, batch_size=1,
                      force_projection=True, apply_mask=True, refine_steps=0),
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
    return g


def clip(prompt, keyframes, refs, sounds, seconds, width, height, seed, prefix, steps=20, videos=(), pins=(), fast=False):
    """fast: a draft, in 4 steps with a lora. A draft has the size of the final: in small clips H3 melts, loses and doubles people.
    keyframes: [(image, second)]. videos: [(file, seconds)], earlier clips to follow. pins: [(file, second)], earlier clips laid in from that second. With references the ref2va model is used and frames are pinned as guides."""
    length = h3_length(seconds)
    use_refs = bool(refs or sounds or videos)
    g = {
        "unet": node("UNETLoader", unet_name=MODELS["h3_refs" if use_refs else "h3_frames"], weight_dtype="default"),
        "model": node("ModelAttentionBackend", model=["unet", 0], attention="comfy kitchen attention"),
        "clip": node("CLIPLoader", clip_name=MODELS["h3_clip"], type="minimax", device="default"),
        "vae": node("VAELoader", vae_name=MODELS["h3_vae"]),
        "avae": node("VAELoader", vae_name=MODELS["h3_audio_vae"]),
        "noise": node("RandomNoise", noise_seed=seed),
        "sampler": node("KSamplerSelect", sampler_name="res_multistep"),
        "sigmas": node("BasicScheduler", model=["model", 0], scheduler="simple", steps=steps, denoise=1),
    }
    common = dict(clip=["clip", 0], vae=["vae", 0], prompt=prompt, width=width, height=height, length=length)
    rest = list(keyframes)
    if use_refs:
        g["text"] = node("MiniMaxH3ReferenceToVideo", audio_vae=["avae", 0], ref_image_size="match" if fast else "max", **common)  # max: the faces of a sheet stay big, for some seconds more
        for i, name in enumerate(refs[:9]):
            g[f"ref{i}"] = node("LoadImage", image=name)
            g["text"]["inputs"][f"ref_images.ref_image_{i}"] = [f"ref{i}", 0]
        # whole, with the extra frames H3 made: a video cut shorter than its part lets a reference picture show up at the end
        for i, (name, part) in enumerate(videos[:3]):
            g[f"vid{i}"] = node("LoadVideo", file=name)
            g[f"vid{i}_all"] = node("GetVideoComponents", video=[f"vid{i}", 0])
            g[f"vid{i}_part"] = node("ImageFromBatch", image=[f"vid{i}_all", 0], batch_index=0, length=h3_length(part))
            g["text"]["inputs"][f"ref_videos.ref_video_{i}"] = [f"vid{i}_part", 0]
        for i, name in enumerate(sounds[:3]):
            g[f"snd{i}"] = node("LoadAudio", audio=name)
            g["text"]["inputs"][f"ref_audios.ref_audio_{i}"] = [f"snd{i}", 0]
    else:
        g["text"] = node("MiniMaxH3ImageToVideo", **common)
        if rest and rest[0][1] == 0:
            g["first"] = node("LoadImage", image=rest.pop(0)[0])
            g["text"]["inputs"]["first_frame"] = ["first", 0]
    if fast:
        g["fast"] = node("LoraLoaderModelOnly", model=["unet", 0], lora_name=MODELS["h3_refs_fast"], strength_model=1.0)
        g["model"]["inputs"]["model"] = ["fast", 0]
        g["sampler"]["inputs"]["sampler_name"] = "euler"
        g["sigmas"]["inputs"]["steps"] = 4
    cond = ["text", 0]
    for i, (name, second) in enumerate(rest):
        g[f"key{i}"] = node("LoadImage", image=name)
        g[f"pin{i}"] = node("MiniMaxH3AddGuide", positive=cond, vae=["vae", 0], latent=["text", 1], image=[f"key{i}", 0],
                            frame_idx=min(length - 1, round(second * FPS)))
        cond = [f"pin{i}", 0]
    # each up to the next pinned thing, in the lengths H3 can pin (17k + 5); it fills the few frames between by itself
    marks = sorted(min(length, round(s * FPS)) for _, s in [*keyframes, *pins])
    for i, (name, second) in enumerate(pins):
        start = round(second * FPS)
        room = min([m for m in marks if m > start], default=length) - start
        if room < 5:
            continue
        n = (room - 5) // 17 * 17 + 5
        g[f"clip{i}"] = node("LoadVideo", file=name)
        g[f"clip{i}_all"] = node("GetVideoComponents", video=[f"clip{i}", 0])
        g[f"clip{i}_part"] = node("ImageFromBatch", image=[f"clip{i}_all", 0], batch_index=0, length=n)
        g[f"clip{i}_sound"] = node("TrimAudioDuration", audio=[f"clip{i}_all", 1], start_index=0, duration=n / FPS)
        g[f"lay{i}"] = node("MiniMaxH3AddGuide", positive=cond, vae=["vae", 0], audio_vae=["avae", 0], latent=["text", 1],
                            image=[f"clip{i}_part", 0], audio=[f"clip{i}_sound", 0], frame_idx=start)
        cond = [f"lay{i}", 0]
    g["guider"] = node("BasicGuider", model=["model", 0], conditioning=cond)
    g["sample"] = node("SamplerCustomAdvanced", noise=["noise", 0], guider=["guider", 0], sampler=["sampler", 0], sigmas=["sigmas", 0], latent_image=["text", 1])
    g["frames"] = node("VAEDecode", samples=["sample", 0], vae=["vae", 0])
    g["sound"] = node("VAEDecodeAudio", samples=["sample", 0], vae=["avae", 0])
    g["video"] = node("CreateVideo", images=["frames", 0], audio=["sound", 0], fps=FPS)
    g["save"] = node("SaveVideo", video=["video", 0], filename_prefix=prefix, format="mp4", codec="h264")
    return g
