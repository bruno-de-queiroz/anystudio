"""The inside of the AnyStudio Clip node, as a plain workflow with fixed ids. See docs/CLIP.md.
Nothing here touches ComfyUI. A picture, sound or clip that goes in is a link, [node id, output], wrapped in Outside; `have` is the set of model and LoRA files that are there.
Steps: the references, one run of the model with the keyframes pinned and the parts laid in, then the small faces painted again."""
import json
import math

from . import faces
from .parts import FACES, FPS, MODELS, SPEED, Lora, applied, chain, needs, node, read_faces, read_loras, speed_lora

CLIP_MODELS = {"h3": "MiniMax H3"}  # the models a clip can be made with. More can come later
QUALITY = ("draft", "final")
IMAGES = 9  # image1 to image9: the references, which the reference model takes
SOUNDS = 3
VIDEOS = 3  # video1 to video3: earlier clips to follow, with their seconds
PARTS = 9  # part1 to part9: finished parts laid in, from their second
KEYS = 9  # key1 to key9: the pictures that are pinned in the clip, from their second
FULL = 20  # the steps of the model without its speed LoRA
DRAFT = 4  # the steps with the speed LoRA
CLIP_FACES = ("picture_clip", "body", "h3_refs", "h3_refs_fast", "h3_clip", "h3_vae", "h3_audio_vae")
MOMENTS = 24  # the most frames of a clip in which the people are named
MAXIMUM = 15  # seconds: one H3 run is 15 seconds at most


def h3_length(seconds):
    """H3 only makes 17k + 5 frames. Round up; the film trims the extra."""
    n = max(5, round(seconds * FPS))
    while n % 17 != 5:
        n += 1
    return n


def read_timed(text, name, number, second, limit):
    """[(number, seconds)] from the JSON of a knob, like [{"key": 1, "at": 0.0}]. The number says which input: 1 to limit."""
    like = f'It looks like [{{"{number}": 1, "{second}": 0.0}}]'
    if not str(text or "").strip():
        return []
    try:
        items = json.loads(text)
    except ValueError:
        raise ValueError(f"{name} is not JSON. {like}") from None
    if not isinstance(items, list) or len(items) > limit:
        raise ValueError(f"{name} must be a list of at most {limit} items. {like}")
    out = []
    for item in items:
        n = item.get(number) if isinstance(item, dict) else None
        s = item.get(second) if isinstance(item, dict) else None
        if isinstance(n, bool) or not isinstance(n, int) or not 1 <= n <= limit:
            raise ValueError(f"{name}: \"{number}\" must be a number from 1 to {limit}, for the input {number}1 to {number}{limit}")
        if isinstance(s, bool) or not isinstance(s, (int, float)) or not math.isfinite(s) or s < 0:
            raise ValueError(f"{name}: \"{second}\" of {number} {n} must be a number of seconds, 0 or more")
        if n in [k for k, _ in out]:
            raise ValueError(f"{name}: {number} {n} is in the list more than once")
        out.append((n, float(s)))
    return out


def _pinned(shots, length):
    """The frame in which each picture is pinned: its second, as a frame of this length of clip."""
    return [(n, min(length - 1, round(s * FPS))) for n, s in shots]


def build(model="h3", prompt="", seconds=3.0, width=672, height=384, seed=0, quality="final", loras="", keyframes="", keys=None, images=(), sounds=(),
          videos="", clips=None, parts="", laid=None, faces_text="", face_images=None, have=frozenset()):
    """The workflow of one clip, and the links to its video, its frames and its sound: references, film, faces.
    keys, clips, laid, face_images: {number: link}. images, sounds: links in their order."""
    if model not in CLIP_MODELS:
        raise ValueError(f"model must be one of {', '.join(CLIP_MODELS)}")
    if quality not in QUALITY:
        raise ValueError(f"quality must be one of {', '.join(QUALITY)}")
    if len(images) > IMAGES or len(sounds) > SOUNDS:
        raise ValueError(f"A clip takes at most {IMAGES} references and {SOUNDS} sounds")
    if not 0.1 <= seconds <= MAXIMUM:
        raise ValueError(f"A clip is from 0.1 to {MAXIMUM} seconds long")
    shots = read_timed(keyframes, "keyframes", "key", "at", KEYS)
    followed = read_timed(videos, "videos", "video", "seconds", VIDEOS)
    placed = read_timed(parts, "parts", "part", "at", PARTS)
    who = read_faces(faces_text)
    keys, clips, laid, face_images = keys or {}, clips or {}, laid or {}, face_images or {}
    for name, given, numbers in (("key", keys, [n for n, _ in shots]), ("video", clips, [n for n, _ in followed]), ("part", laid, [n for n, _ in placed])):
        for n in numbers:
            if given.get(n) is None:
                raise ValueError(f"connect a picture or clip to {name}{n}")
    for name, _, face in who:
        if face_images.get(face) is None:
            raise ValueError(f"faces: connect a picture to face{face}, the face of {name}")

    length = h3_length(seconds)
    use_refs = bool(images or sounds or followed)
    # the speed LoRA is the draft: it is there only in a draft, and the user can switch it off
    mine = [Lora(MODELS["h3_refs_fast"], SPEED, (MODELS["h3_refs_fast"],))] if quality == "draft" else []
    g = {"unet": node("UNETLoader", unet_name=MODELS["h3_refs" if use_refs else "h3_frames"], weight_dtype="default")}
    lora = applied(read_loras(loras), have, mine)
    last = chain(g, lora)
    fast = speed_lora(lora) is not None
    g.update({
        "model": node("ModelAttentionBackend", model=last, attention="comfy kitchen attention"),
        "clip": node("CLIPLoader", clip_name=MODELS["h3_clip"], type="minimax", device="default"),
        "vae": node("VAELoader", vae_name=MODELS["h3_vae"]),
        "avae": node("VAELoader", vae_name=MODELS["h3_audio_vae"]),
        "noise": node("RandomNoise", noise_seed=seed),
        "sampler": node("KSamplerSelect", sampler_name="euler" if fast else "res_multistep"),
        "sigmas": node("BasicScheduler", model=["model", 0], scheduler="simple", steps=DRAFT if fast else FULL, denoise=1),
    })

    # 1. references: pictures, sounds and earlier clips to follow
    common = dict(clip=["clip", 0], vae=["vae", 0], prompt=prompt, width=width, height=height, length=length)
    rest = list(shots)
    if use_refs:
        g["text"] = node("MiniMaxH3ReferenceToVideo", audio_vae=["avae", 0], ref_image_size="match" if fast else "max", **common)  # max: the faces of a sheet stay big, for some seconds more
        for i, picture in enumerate(images):
            g["text"]["inputs"][f"ref_images.ref_image_{i}"] = picture
        # whole, with the extra frames H3 made: a video cut shorter than its part lets a reference picture show up at the end
        for i, (n, part) in enumerate(followed):
            g[f"vid{i}_all"] = node("GetVideoComponents", video=clips[n])
            g[f"vid{i}_part"] = node("ImageFromBatch", image=[f"vid{i}_all", 0], batch_index=0, length=h3_length(part))
            g["text"]["inputs"][f"ref_videos.ref_video_{i}"] = [f"vid{i}_part", 0]
        for i, sound in enumerate(sounds):
            g["text"]["inputs"][f"ref_audios.ref_audio_{i}"] = sound
    else:
        g["text"] = node("MiniMaxH3ImageToVideo", **common)
        if rest and rest[0][1] == 0:
            g["text"]["inputs"]["first_frame"] = keys[rest.pop(0)[0]]

    # 2. film: one run of the model. The pictures are pinned at their seconds, and the parts are laid in where they belong
    cond = ["text", 0]
    for i, (n, frame) in enumerate(_pinned(rest, length)):
        g[f"pin{i}"] = node("MiniMaxH3AddGuide", positive=cond, vae=["vae", 0], latent=["text", 1], image=keys[n], frame_idx=frame)
        cond = [f"pin{i}", 0]
    # each part up to the next pinned thing, in the lengths H3 can pin (17k + 5); it fills the few frames between by itself
    marks = sorted(min(length, round(s * FPS)) for _, s in [*shots, *placed])
    for i, (n, second) in enumerate(placed):
        start = round(second * FPS)
        room = min([m for m in marks if m > start], default=length) - start
        if room < 5:
            continue
        count = (room - 5) // 17 * 17 + 5
        g[f"clip{i}_all"] = node("GetVideoComponents", video=laid[n])
        g[f"clip{i}_part"] = node("ImageFromBatch", image=[f"clip{i}_all", 0], batch_index=0, length=count)
        g[f"clip{i}_sound"] = node("TrimAudioDuration", audio=[f"clip{i}_all", 1], start_index=0, duration=count / FPS)
        g[f"lay{i}"] = node("MiniMaxH3AddGuide", positive=cond, vae=["vae", 0], audio_vae=["avae", 0], latent=["text", 1],
                            image=[f"clip{i}_part", 0], audio=[f"clip{i}_sound", 0], frame_idx=start)
        cond = [f"lay{i}", 0]
    g["guider"] = node("BasicGuider", model=["model", 0], conditioning=cond)
    g["sample"] = node("SamplerCustomAdvanced", noise=["noise", 0], guider=["guider", 0], sampler=["sampler", 0], sigmas=["sigmas", 0], latent_image=["text", 1])
    g["frames"] = node("VAEDecode", samples=["sample", 0], vae=["vae", 0])
    g["sound"] = node("VAEDecodeAudio", samples=["sample", 0], vae=["avae", 0])
    g["video"] = node("CreateVideo", images=["frames", 0], audio=["sound", 0], fps=FPS)

    # 3. faces: the small faces are painted again from their pictures. Left out when the models are not there
    if who and all(MODELS[m] in have for m in CLIP_FACES):
        pictures = [(name, what, face_images[face]) for name, what, face in who]
        clip_faces(g, pictures, faces.question([(name, what) for name, what, _ in who]), seconds, seed)
    needs(g, have, "The clip")
    return g, (["video", 0], list(g["video"]["inputs"]["images"]), ["sound", 0])


def clip_faces(g, who, question, seconds, seed):
    """Paints the small faces of a finished clip again. who: [(name, what they are, link to the picture of the face)].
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
    for k, (name, what, picture) in enumerate(who, 1):
        text = (f"subject_definitions:\n<Subject 1> A {what}. <Picture 1> is a reference of the face.\n\n"
                "summary:\n[reference generation] One continuous close shot follows <Subject 1>.\n\n"
                "retention_analysis:\n<Subject 1> keeps exactly the face, age, hair and skin of <Picture 1>.\n\n"
                "detailed_description:\n[Shot 1] The camera follows the head of <Subject 1>, who moves naturally. The face is sharp and natural, with clear eyes, nose and mouth. "
                "The art style, light, clothes and place stay as they are. Nobody else is there and there is no text.\n\n"
                "overall_soundscape:\nQuiet room tone.\n\nnon_diegetic_music:\nN/A")
        new |= {
            f"face{k}_part": node("AnyStudioFollow", images=last, seen=["face_when", 1], found=["face_way", 2], pose=["face_pose", 0], name=name),
            f"face{k}_text": node("MiniMaxH3ReferenceToVideo", audio_vae=["avae", 0], ref_image_size="match", clip=["clip", 0], vae=["vae", 0], prompt=text, width=640, height=640, length=n,
                                  **{"ref_images.ref_image_0": picture}),
            f"face{k}_start": node("VAEEncode", pixels=[f"face{k}_part", 0], vae=["vae", 0]),
            f"face{k}_split": node("LTXVSeparateAVLatent", av_latent=[f"face{k}_text", 1]),
            f"face{k}_join": node("LTXVConcatAVLatent", video_latent=[f"face{k}_start", 0], audio_latent=[f"face{k}_split", 1]),
            f"face{k}_guider": node("BasicGuider", model=["face_model", 0], conditioning=[f"face{k}_text", 0]),
            f"face{k}_sample": node("SamplerCustomAdvanced", noise=["face_noise", 0], guider=[f"face{k}_guider", 0], sampler=["face_sampler", 0], sigmas=["face_sigmas", 0], latent_image=[f"face{k}_join", 0]),
            f"face{k}_frames": node("VAEDecode", samples=[f"face{k}_sample", 0], vae=["vae", 0]),
            f"face{k}": node("AnyStudioFaces", images=[f"face{k - 1}", 0] if k > 1 else last, way=[f"face{k}_part", 1], painted=[f"face{k}_frames", 0]),
        }
    g.update(new)
    g["video"]["inputs"]["images"] = [f"face{len(who)}", 0]
    return g
