"""The ComfyUI workflows the storyboard runs. Plain dictionaries in API format, local models only."""
import math
import re

FPS = 24
MODELS = {
    "picture": "qwen_image_2.1_int8_convrot.safetensors",
    "picture_fast": "p_q_image_2.1_5_steps_v0.1_comfyui_bf16.safetensors",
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


def picture(prompt, images, width, height, seed, prefix, model="qwen"):
    """The app writes <image1>, <image2>... in its prompts; each model gets them the way it was trained on."""
    g = PICTURE[model][1](prompt, len(images), width, height, seed)
    g["save"] = node("SaveImage", images=g.pop("result"), filename_prefix=prefix)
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


def picture_models(files, nodes):
    """The picture models this computer can run. files(folder) lists file names."""
    have = {f for folder in ("diffusion_models", "loras", "text_encoders", "vae") for f in files(folder)}
    needs = {"klein": "Flux3PDDLoader", "pimage": "PH3ImageConditioning", "qwen": "TextEncodeQwenImage21"}
    return [{"id": k, "name": name} for k, (name, _, parts) in PICTURE.items() if needs[k] in nodes and all(MODELS[p] in have for p in parts)]


def extract(question, images):
    """images: the frame, then the pictures of things that already have a name."""
    g = {
        "frame": node("LoadImage", image=images[0]),
        "clip": node("CLIPLoader", clip_name=MODELS["picture_clip"], type="qwen_image", device="default"),
        "ask": {"class_type": "TextGenerateV2", "inputs": {"clip": ["clip", 0], "prompt": question, "max_length": 1536, "sampling_mode": "off", "images.image1": ["frame", 0]}},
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
    for i, name in enumerate(images[1:], 2):
        g[f"known{i}"] = node("LoadImage", image=name)
        g["ask"]["inputs"][f"images.image{i}"] = [f"known{i}", 0]
    return g


def clip(prompt, keyframes, refs, sounds, seconds, width, height, seed, prefix, steps=20, videos=(), pins=()):
    """keyframes: [(image, second)]. videos: [(file, seconds)], earlier clips to follow. pins: [(file, second)], earlier clips laid in from that second. With references the ref2va model is used and frames are pinned as guides."""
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
        g["text"] = node("MiniMaxH3ReferenceToVideo", audio_vae=["avae", 0], ref_image_size="match", **common)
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
