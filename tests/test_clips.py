"""The workflow inside the AnyStudio Clip node. Nothing runs here: golden.json holds the clips that the code before the node sent (clip() and clip_faces() in graphs.py),
and they are compared by shape, see shape.py. The Load nodes and the Save node are outside the node now, so they are not in the comparison.

Differences that the design asks for, and that the golden tests therefore accept:
- the pictures, sounds and clips are links that come in, not Load nodes inside;
- the Save node is outside: the node gives its video, its frames and its sound.
"""
import json
import os

import pytest

from comfy import ROOT, broken
from shape import same

with open(os.path.join(ROOT, "tests", "golden.json"), encoding="utf8") as f:
    GOLDEN = json.load(f)
W, H, SEED = 672, 384, 5
WHO = [("Mara", "woman", "m.png"), ("Ben", "small boy", "b.png")]


@pytest.fixture(scope="module")
def cl(pack):
    return pack.clips


@pytest.fixture(scope="module")
def have(pack):
    return set(pack.graphs.MODELS.values())


@pytest.fixture(scope="module")
def M(pack):
    return pack.parts.MODELS


def L(name):
    """A picture, sound or clip that comes from outside, as the link the node gets."""
    from anystudio.parts import Outside
    return Outside([f"load:{name}", 0])


def files(n):
    return [f"r{i}.png" for i in range(1, n + 1)]


def new(cl, have, keys=(), refs=(), sounds=(), seconds=3.0, fast=False, videos=(), pins=(), faces=(), **more):
    """The node with the knobs that the old clip() took: keys [(file, second)], refs, sounds, videos [(file, seconds)], pins [(file, second)], and faces [(name, what, file)]."""
    keys_json = json.dumps([{"key": i, "at": s} for i, (_, s) in enumerate(keys, 1)])
    videos_json = json.dumps([{"video": i, "seconds": s} for i, (_, s) in enumerate(videos, 1)])
    parts_json = json.dumps([{"part": i, "at": s} for i, (_, s) in enumerate(pins, 1)])
    faces_json = json.dumps([{"name": n, "what": w, "face": k} for k, (n, w, _) in enumerate(faces, 1)])
    knobs = dict(prompt="prompt", seconds=seconds, width=W, height=H, seed=SEED, quality="draft" if fast else "final", keyframes=keys_json,
                 keys={i: L(n) for i, (n, _) in enumerate(keys, 1)}, images=[L(r) for r in refs], sounds=[L(s) for s in sounds],
                 videos=videos_json, clips={i: L(n) for i, (n, _) in enumerate(videos, 1)}, parts=parts_json, laid={i: L(n) for i, (n, _) in enumerate(pins, 1)},
                 faces_text=faces_json, face_images={k: L(p) for k, (_, _, p) in enumerate(faces, 1)}, have=have)
    return cl.build(**{**knobs, **more})


def whole(result):
    """The workflow with stand-ins for the links that come from outside, so that ComfyUI's own check can run on it."""
    g = result[0]
    stand = {}
    for n in g.values():
        for v in n["inputs"].values():
            if isinstance(v, list) and len(v) == 2 and isinstance(v[0], str) and v[0].startswith("load:"):
                stand[v[0]] = {"class_type": "LoadImage", "inputs": {"image": v[0]}}
    assert not broken({**g, **stand}), "every link goes somewhere"
    return g


CASES = {
    "clip/text/first-last": dict(keys=[("a.png", 0), ("b.png", 2.9)]),
    "clip/text/middle": dict(keys=[("a.png", 0), ("b.png", 1.5), ("c.png", 3)]),
    "clip/text/long": dict(keys=[("a.png", 0), ("b.png", 14.0)], seconds=15.0),
    "clip/text/short": dict(keys=[("a.png", 0)], seconds=0.1),
    "clip/text/draft": dict(keys=[("a.png", 0)], fast=True),
    "clip/text/final": dict(keys=[("a.png", 0)]),
    "clip/refs/final": dict(refs=files(2)),
    "clip/refs/draft": dict(refs=files(2), fast=True),
    "clip/refs-sounds-videos/final": dict(keys=[("a.png", 0)], refs=files(3), sounds=["s1.wav"], videos=[("v1.mp4", 2.0)]),
    "clip/refs-sounds-videos/draft": dict(keys=[("a.png", 0)], refs=files(3), sounds=["s1.wav"], videos=[("v1.mp4", 2.0)], fast=True),
    "clip/pins": dict(keys=[("c.png", 5)], seconds=5.0, pins=[("p1.mp4", 0.0), ("p2.mp4", 2.0)]),
    "clip/pins/draft": dict(keys=[("c.png", 5)], seconds=5.0, pins=[("p1.mp4", 0.0), ("p2.mp4", 2.0)], fast=True),
}


@pytest.mark.parametrize("name", sorted(CASES))
def test_a_clip_is_made_as_before(cl, have, name):
    g, result = new(cl, have, **CASES[name])
    same((g, result[0]), GOLDEN[name], ["video", 0])
    assert len(result) == 3, "the video, the frames and the sound"


@pytest.mark.parametrize("draft", [False, True])
@pytest.mark.parametrize("count", [1, 2])
def test_small_faces_of_a_clip_are_as_before(cl, have, count, draft):
    name = f"clip/faces/{count}-{'draft' if draft else 'final'}"
    faces = WHO[:count]
    g, result = new(cl, have, refs=["a.png"], fast=draft, faces=[(n, w, p) for n, w, p in faces])
    same((g, result[0]), GOLDEN[name], ["video", 0])


def test_the_model_steps_and_the_faces_are_as_designed(cl, have):
    g, _ = new(cl, have, refs=["a.png"], fast=True, faces=WHO)
    assert g["video"]["inputs"]["images"] == ["face2", 0] and g["face1"]["inputs"]["images"] == ["frames", 0]
    assert len([n for n in g.values() if n["class_type"] == "UNETLoader"]) == 2, "the faces load their own model, once"
    assert g["face1_text"]["inputs"]["length"] == g["text"]["inputs"]["length"]


def test_every_optional_input_can_be_missing(cl, have):
    g, _ = new(cl, have)
    whole(new(cl, have))
    assert g["text"]["class_type"] == "MiniMaxH3ImageToVideo" and "first_frame" not in g["text"]["inputs"]
    assert not any(k.startswith(("pin", "lay", "clip0", "clip1", "face", "vid0", "vid1", "vid2")) for k in g), "no pins, no parts, no faces"
    bare, _ = cl.build(prompt="x", have=have)
    assert set(bare) == set(g), "the same parts as with nothing at all"


def test_a_clip_from_text_alone(cl, have, M):
    g, _ = new(cl, have)
    assert g["text"]["class_type"] == "MiniMaxH3ImageToVideo" and "first_frame" not in g["text"]["inputs"]
    assert g["unet"]["inputs"]["unet_name"] == M["h3_frames"]


def test_a_draft_takes_few_steps_with_the_lora(cl, have):
    for refs in ([], ["mara.png"]):
        final, _ = new(cl, have, refs=refs)
        draft, _ = new(cl, have, refs=refs, fast=True)
        g, gd = final, draft
        assert "fast" not in g and g["sigmas"]["inputs"]["steps"] == 20 and g["sampler"]["inputs"]["sampler_name"] == "res_multistep"
        assert gd["model"]["inputs"]["model"] == ["fast", 0] and gd["fast"]["inputs"]["model"] == ["unet", 0]
        assert gd["sigmas"]["inputs"]["steps"] == 4 and gd["sampler"]["inputs"]["sampler_name"] == "euler"
        if refs:
            assert g["text"]["inputs"]["ref_image_size"] == "max" and gd["text"]["inputs"]["ref_image_size"] == "match"


def test_a_clip_between_pictures(cl, have):
    g, _ = new(cl, have, keys=[("a.png", 0), ("b.png", 1.5), ("c.png", 3)])
    assert g["text"]["inputs"]["first_frame"] == L("a.png")
    assert [(g[f"pin{i}"]["inputs"]["image"], g[f"pin{i}"]["inputs"]["frame_idx"]) for i in (0, 1)] == [(L("b.png"), 36), (L("c.png"), 72)]
    assert g["guider"]["inputs"]["conditioning"] == ["pin1", 0]


def test_the_last_picture_stays_inside_the_clip(cl, have):
    g, _ = new(cl, have, keys=[("a.png", 0), ("b.png", 99)])
    assert g["pin0"]["inputs"]["frame_idx"] == g["text"]["inputs"]["length"] - 1


def test_references_use_the_other_model_and_its_limits(cl, have, M):
    g, _ = new(cl, have, keys=[("a.png", 0)], refs=files(9), sounds=["s1.wav", "s2.wav", "s3.wav"], videos=[("v1.mp4", 2), ("v2.mp4", 2), ("v3.mp4", 2)])
    inputs = g["text"]["inputs"]
    assert g["unet"]["inputs"]["unet_name"] == M["h3_refs"]
    assert [sum(k.startswith(p) for k in inputs) for p in ("ref_images.", "ref_audios.", "ref_videos.")] == [9, 3, 3]
    assert g["pin0"]["inputs"]["frame_idx"] == 0, "the first picture is pinned, because this model has no first frame"
    assert inputs["ref_audios.ref_audio_0"] == L("s1.wav") and inputs["ref_videos.ref_video_0"] == ["vid0_part", 0]


def test_previews_are_laid_into_the_clip_without_overlapping(cl, have):
    g, _ = new(cl, have, keys=[("c.png", 5)], pins=[("p1.mp4", 0), ("p2.mp4", 2)], seconds=5)
    a, b = g["lay0"]["inputs"], g["lay1"]["inputs"]
    long = [g[f"clip{i}_part"]["inputs"]["length"] for i in (0, 1)]
    assert (a["frame_idx"], b["frame_idx"]) == (0, 48)
    assert all(n % 17 == 5 for n in long) and long[0] <= 48 and 48 + long[1] <= 120
    assert g["clip0_sound"]["inputs"]["duration"] == long[0] / 24


def test_a_preview_without_room_is_left_out(cl, have):
    g, _ = new(cl, have, keys=[("b.png", .1)], pins=[("p.mp4", 0)])
    assert "lay0" not in g


@pytest.mark.parametrize("seconds, count", [(1, 4), (3, 7), (15, 24)])
def test_small_faces_of_a_clip_count_the_moments(cl, have, seconds, count):
    g, _ = new(cl, have, refs=["a.png"], seconds=seconds, fast=True, faces=WHO)
    assert sum(n["class_type"] == "TextGenerateV2" for n in g.values()) == count == g["face_when"]["inputs"]["count"]
    assert "small boy" in g["face2_text"]["inputs"]["prompt"] and g["video"]["inputs"]["audio"] == ["sound", 0], "the sound stays"


def test_the_length_of_h3(cl):
    for seconds, frames in [(.1, 5), (1, 39), (3, 73), (15, 362)]:
        assert cl.h3_length(seconds) == frames and frames % 17 == 5 and frames >= seconds * 24


def test_the_knobs_are_checked(cl, have):
    bad = [
        (dict(images=[L(f) for f in files(10)]), "at most 9 references"),
        (dict(quality="good"), "quality must be"),
        (dict(model="none"), "model must be"),
        (dict(seconds=16.0), "0.1 to 15"),
        (dict(keyframes="{"), "keyframes is not JSON"),
        (dict(keyframes='[{"key": 17, "at": 0}]'), "from 1 to 16"),
        (dict(keyframes='[{"key": 1, "at": -1}]'), "number of seconds"),
        (dict(keyframes='[{"key": 1, "at": 0}, {"key": 1, "at": 2}]'), "more than once"),
        (dict(keyframes='[{"key": 2, "at": 0}]'), "connect a picture or clip to key2"),
        (dict(videos="x"), "videos is not JSON"),
        (dict(loras="{"), "loras is not JSON"),
        (dict(faces_text='[{"name": "Mara", "what": "woman", "face": 1}]'), "connect a picture to face1"),
        (dict(faces_text="[1]"), "faces"),
    ]
    for knobs, message in bad:
        with pytest.raises(ValueError, match=message):
            cl.build(prompt="x", have=have, **{"keys": {}, "clips": {}, "laid": {}, "face_images": {}, **knobs})


def test_a_missing_model_is_named(cl, have, pack):
    name = pack.graphs.MODELS["h3_refs"]
    with pytest.raises(ValueError, match=f"The clip needs {name}.*models/diffusion_models"):
        new(cl, have - {name}, refs=["a.png"])


def test_the_faces_wait_for_their_models(cl, have, pack):
    g, _ = new(cl, have - {pack.graphs.MODELS["picture_clip"]}, refs=["a.png"], faces=WHO)
    assert not any(k.startswith("face") for k in g)


@pytest.mark.parametrize("draft", [False, True])
def test_loras_off_and_strength(cl, have, pack, draft):
    M = pack.graphs.MODELS
    there = have | {"a.safetensors"}
    loras = lambda *items: json.dumps([{"name": n, "on": on, "strength": s} for n, on, s in items])
    g, _ = new(cl, there, keys=[("a.png", 0)], fast=draft, loras=loras((M["h3_refs_fast"], False, 1.0)))
    assert "fast" not in g and g["sigmas"]["inputs"]["steps"] == 20, "off: the full steps"
    g, _ = new(cl, there, keys=[("a.png", 0)], fast=draft, loras=loras((M["h3_refs_fast"], True, .5), ("a.safetensors", True, -1.0)))
    if draft:
        assert g["fast"]["inputs"]["strength_model"] == .5 and g["fast"]["inputs"]["lora_name"] == M["h3_refs_fast"]
        assert g["lora1"]["inputs"]["lora_name"] == "a.safetensors" and g["lora1"]["inputs"]["model"] == ["fast", 0]
        assert g["sigmas"]["inputs"]["steps"] == 4
    else:
        assert "fast" not in g and g["lora1"]["inputs"]["strength_model"] == .5 and g["sigmas"]["inputs"]["steps"] == 20, "a listed LoRA is used, the steps stay"


def test_the_same_ids_and_loaders_for_another_seed(cl, have):
    one, _ = new(cl, have, keys=[("a.png", 0), ("b.png", 2)], refs=files(2), fast=True, seed=1, faces=WHO[:1])
    two, _ = new(cl, have, keys=[("a.png", 0), ("b.png", 2)], refs=files(2), fast=True, seed=2, faces=WHO[:1])
    assert list(one) == list(two)
    loaders = lambda g: {k: n for k, n in g.items() if "Loader" in n["class_type"]}
    assert loaders(one) == loaders(two) and loaders(one)
    assert one["noise"]["inputs"]["noise_seed"] == 1 and two["noise"]["inputs"]["noise_seed"] == 2


def test_the_node_is_only_the_inside(cl, have):
    g, result = new(cl, have, keys=[("a.png", 0)])
    assert not any(n["class_type"].startswith("Save") for n in g.values()), "saving is outside"
    assert all(isinstance(r, list) for r in result) and len(result) == 3


def test_the_node_expands_into_its_own_parts(pack):
    """What the node gives ComfyUI: its parts with ids that start with its id, the links from outside as they are, and the ids the same for another seed."""
    knobs = dict(model="h3", prompt="x", seconds=3.0, width=672, height=384, seed=1, quality="final", keyframes='[{"key": 1, "at": 0}]', key1=["1", 0],
                 image1=["2", 0], sound1=["3", 0], video1=["4", 0], videos='[{"video": 1, "seconds": 2.0}]', part1=["5", 0], parts='[{"part": 1, "at": 1.0}]',
                 faces='[{"name": "Mara", "what": "woman", "face": 1}]', face1=["6", 0])
    out = pack.AnyStudioClip().make(unique_id="7", **knobs)
    g, (video, frames, sound) = out["expand"], out["result"]
    assert all(k.startswith("7.") for k in g) and video[0] in g and frames[0] in g and sound[0] in g
    outside = {v[0] for n in g.values() for v in n["inputs"].values() if isinstance(v, list) and v[0] not in g}
    assert outside == {"1", "2", "3", "4", "5", "6"}, "the pictures, sounds and clips keep their ids"
    assert not broken({**g, **{k: {"class_type": "LoadImage", "inputs": {}} for k in outside}})
    other = pack.AnyStudioClip().make(unique_id="7", **{**knobs, "seed": 2, "prompt": "something else"})["expand"]
    assert list(other) == list(g), "the ids stay, so ComfyUI keeps the models"


def test_the_progress_bar_goes_with_the_clock(pack, comfy):
    """The times of a real preview: 126 seconds, 3 seconds long, with three faces. The bar may be ahead or behind, but not far."""
    knobs = dict(model="h3", prompt="x", seconds=3.0, width=1376, height=736, seed=1, quality="draft", image1=["1", 0], face1=["2", 0],
                 faces=json.dumps([{"name": n, "what": "woman", "face": 1} for n in ("Mara", "Ana", "Eva")]))
    out = pack.AnyStudioClip().make(unique_id="7", **knobs)
    (kind, told, client), = comfy.told
    assert (kind, told["prompt_id"], client) == ("anystudio.steps", "job", "me")
    steps = told["steps"]
    assert set(steps) <= set(out["expand"])
    clock = {"text": 15, "sample": 41, "frames": 47, "face_ask0": 50, "face_ask6": 58, "face_pose": 64, "face1_text": 68, "face1_sample": 81, "face1": 91,
             "face2_sample": 104, "face2": 108, "face3_sample": 119, "face3": 126}
    done, order = 0, iter(steps_in_order(steps))
    for name, second in clock.items():
        for step in order:
            done += steps[step]
            if step == f"7.{name}":
                break
        assert abs(done / sum(steps.values()) - second / 126) < .1, f"{name}: {done / sum(steps.values()):.0%} at {second / 126:.0%}"


def steps_in_order(steps):
    """As ComfyUI ran them: the clip, the questions, the pose, then face after face."""
    parts = ["text", "sample", "frames", *(f"face_ask{i}" for i in range(7)), "face_pose", *(f"face{k}{p}" for k in (1, 2, 3) for p in ("_text", "_start", "_sample", "_frames", ""))]
    assert sorted(f"7.{p}" for p in parts) == sorted(steps)
    return [f"7.{p}" for p in parts]
