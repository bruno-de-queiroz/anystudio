"""The workflows sent to ComfyUI. Nothing runs here: this checks that they are complete and hold what was asked."""
import os

import pytest

from comfy import ROOT, broken


@pytest.fixture(scope="module")
def graphs(pack):
    return pack.graphs


def whole(graph):
    assert not broken(graph)
    used = {v[0] for n in graph.values() for v in n["inputs"].values() if isinstance(v, list)}
    ends = {"SaveImage", "SaveVideo", "AnyStudioFound"}
    assert not [k for k, n in graph.items() if k not in used and n["class_type"] not in ends], "every part is used"
    return graph


@pytest.mark.parametrize("seconds, frames", [(.1, 5), (1, 39), (3, 73), (15, 362)])
def test_h3_gets_a_length_it_can_make(graphs, seconds, frames):
    assert graphs.h3_length(seconds) == frames and frames % 17 == 5 and frames >= seconds * 24


@pytest.mark.parametrize("count", [0, 1, 3])
@pytest.mark.parametrize("model", ["qwen", "klein", "pimage"])
def test_every_picture_model(graphs, model, count):
    files = [f"storyboard/a/{i}.png" for i in range(count)]
    g = whole(graphs.picture("Paint <image1> like <image2>", files, 1344, 768, 7, "storyboard/a/x", model))
    assert [g[f"image{i + 1}"]["inputs"]["image"] for i in range(count)] == files
    assert g["save"]["inputs"]["filename_prefix"] == "storyboard/a/x"
    size = next(n["inputs"] for n in g.values() if "width" in n["inputs"] and n["class_type"] in ("EmptyLatentImage", "EmptyFlux2LatentImage", "ImageScale"))
    assert (size["width"], size["height"]) == (1344, 768)
    seed = {"qwen": ("sample", "seed")}.get(model, ("noise", "noise_seed"))
    assert g[seed[0]]["inputs"][seed[1]] == 7


@pytest.mark.parametrize("model, words", [("qwen", "<image1> <image2>"), ("klein", "<ref_image_0> <ref_image_1>"), ("pimage", "<Picture 1> <Picture 2>")])
def test_each_model_gets_its_own_names_for_pictures(graphs, model, words):
    g = graphs.picture("<image1> <image2>", ["a", "b"], 64, 64, 1, "x", model)
    assert (g["text"]["inputs"].get("prompt") or g["text"]["inputs"]["text"]) == words


def test_only_installed_picture_models_are_offered(graphs):
    nodes = {"TextEncodeQwenImage21", "Flux3PDDLoader", "PH3ImageConditioning"}
    everything = list(graphs.MODELS.values())
    offered = lambda files, nodes: [m["id"] for m in graphs.picture_models(lambda folder: files, nodes)]
    assert offered(everything, nodes) == ["qwen", "klein", "pimage"]
    assert offered(everything, nodes - {"Flux3PDDLoader"}) == ["qwen", "pimage"]
    assert offered([f for f in everything if f != graphs.MODELS["klein_vae"]], nodes) == ["qwen", "pimage"]
    assert offered([], nodes) == []


def test_reading_a_picture(graphs):
    g = whole(graphs.extract("What is in it?", ["frame.png", "mara.png", "room.png"]))
    assert g["ask"]["inputs"]["prompt"] == "What is in it?"
    assert g["ask"]["inputs"]["images.image3"] == ["known3", 0] and g["known3"]["inputs"]["image"] == "room.png"


def make(graphs, keys=(), refs=(), sounds=(), seconds=3, **more):
    return whole(graphs.clip("prompt", list(keys), list(refs), list(sounds), seconds, 672, 384, 5, "storyboard/a/clip", **more))


def test_a_clip_from_text_alone(graphs):
    g = make(graphs)
    assert g["text"]["class_type"] == "MiniMaxH3ImageToVideo" and "first_frame" not in g["text"]["inputs"]
    assert g["unet"]["inputs"]["unet_name"] == graphs.MODELS["h3_frames"]


def test_a_clip_between_pictures(graphs):
    g = make(graphs, [("a.png", 0), ("b.png", 1.5), ("c.png", 3)])
    assert g["first"]["inputs"]["image"] == "a.png"
    assert [(g[f"key{i}"]["inputs"]["image"], g[f"pin{i}"]["inputs"]["frame_idx"]) for i in (0, 1)] == [("b.png", 36), ("c.png", 72)]
    assert g["guider"]["inputs"]["conditioning"] == ["pin1", 0]


def test_the_last_picture_stays_inside_the_clip(graphs):
    g = make(graphs, [("a.png", 0), ("b.png", 99)])
    assert g["pin0"]["inputs"]["frame_idx"] == g["text"]["inputs"]["length"] - 1


def test_references_use_the_other_model_and_its_limits(graphs):
    g = make(graphs, [("a.png", 0)], [f"r{i}.png" for i in range(12)], [f"s{i}.wav" for i in range(5)], videos=[(f"v{i}.mp4", 2) for i in range(4)])
    inputs = g["text"]["inputs"]
    assert g["unet"]["inputs"]["unet_name"] == graphs.MODELS["h3_refs"]
    assert [sum(k.startswith(p) for k in inputs) for p in ("ref_images.", "ref_audios.", "ref_videos.")] == [9, 3, 3]
    assert g["pin0"]["inputs"]["frame_idx"] == 0, "the first picture is pinned, because this model has no first frame"


def test_previews_are_laid_into_the_clip_without_overlapping(graphs):
    g = make(graphs, [("c.png", 5)], pins=[("p1.mp4", 0), ("p2.mp4", 2)], seconds=5)
    a, b = g["lay0"]["inputs"], g["lay1"]["inputs"]
    long = [g[f"clip{i}_part"]["inputs"]["length"] for i in (0, 1)]
    assert (a["frame_idx"], b["frame_idx"]) == (0, 48)
    assert all(n % 17 == 5 for n in long) and long[0] <= 48 and 48 + long[1] <= 120
    assert g["clip0_sound"]["inputs"]["duration"] == long[0] / 24


def test_a_preview_without_room_is_left_out(graphs):
    assert "lay0" not in make(graphs, [("b.png", .1)], pins=[("p.mp4", 0)])


def test_the_readme_names_every_model_file(graphs):
    with open(os.path.join(ROOT, "README.md"), encoding="utf8") as f:
        text = f.read()
    assert [f for f in graphs.MODELS.values() if f.removesuffix(".safetensors") not in text] == []
