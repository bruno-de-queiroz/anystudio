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
    ends = {"SaveImage", "SaveVideo", "AnyStudioFound", "AnyStudioSaid"}
    assert not [k for k, n in graph.items() if k not in used and n["class_type"] not in ends], "every part is used"
    return graph


@pytest.mark.parametrize("seconds, frames", [(.1, 5), (1, 39), (3, 73), (15, 362)])
def test_h3_gets_a_length_it_can_make(graphs, seconds, frames):
    assert graphs.h3_length(seconds) == frames and frames % 17 == 5 and frames >= seconds * 24


def test_only_installed_picture_models_are_offered(graphs):
    nodes = {"TextEncodeQwenImage21", "Flux3PDDLoader", "PH3ImageConditioning"}
    everything = list(graphs.MODELS.values())
    offered = lambda files, nodes: [m["id"] for m in graphs.picture_models(lambda folder: files, nodes)]
    assert offered(everything, nodes) == ["qwen", "klein", "pimage"]
    assert offered(everything, nodes - {"Flux3PDDLoader"}) == ["qwen", "pimage"]
    assert offered([f for f in everything if f != graphs.MODELS["klein_vae"]], nodes) == ["qwen", "pimage"]
    assert offered([], nodes) == []
    drawn = nodes | {"ZImageFunControlnet"}
    posed = lambda files, nodes: [m["id"] for m in graphs.picture_models(lambda folder: files, nodes) if m["posed"]]
    assert posed(everything, nodes) == [], "ComfyUI is too old for the ControlNet"
    assert posed(everything, nodes | {"MiniMaxH3FunControlNetApply"}) == ["pimage"]
    assert posed(everything, drawn) == ["qwen"] and posed([f for f in everything if f != graphs.MODELS["picture_control"]], drawn) == []
    assert posed([f for f in everything if f != graphs.MODELS["h3_control"]], nodes | {"MiniMaxH3FunControlNetApply"}) == []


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


def test_a_draft_takes_few_steps_with_the_lora(graphs):
    for refs in ([], ["mara.png"]):
        slow, g = make(graphs, refs=refs), make(graphs, refs=refs, fast=True)
        assert "fast" not in slow and slow["sigmas"]["inputs"]["steps"] == 20
        assert g["model"]["inputs"]["model"] == ["fast", 0] and g["fast"]["inputs"]["model"] == ["unet", 0]
        assert g["sigmas"]["inputs"]["steps"] == 4 and g["sampler"]["inputs"]["sampler_name"] == "euler"
    assert slow["text"]["inputs"]["ref_image_size"] == "max" and g["text"]["inputs"]["ref_image_size"] == "match"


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


def test_where_people_stand(graphs, pack):
    text = pack.look.where([("Mara", "a woman, 165 cm tall")], "Mara cooks.", [("stand", "Stand"), ("work", "Work at a table")])
    assert "- Mara (a woman, 165 cm tall)" in text and '"Mara cooks."' in text and '"work" (work at a table)' in text and '[{"name"' in text
    ask = whole(graphs.where(text, "place.png"))["ask"]["inputs"]
    assert ask["prompt"] == text and ask["sampling_mode"] == "off", "the same question gets the same answer"
    again = whole(graphs.where(text, "place.png", seed=7))["ask"]["inputs"]
    assert again["sampling_mode"] == "on" and again["sampling_mode.seed"] == 7 and again["images.image1"] == ["frame", 0]
    assert whole(graphs.extract("What is there?", ["a.png"], 7))["ask"]["inputs"]["sampling_mode.seed"] == 7


def test_what_is_around_people(graphs, pack):
    text = pack.look.spots(3, [2], [3])
    assert "numbered from 1 to 3" in text and text.count('"where"') == 3 and "Number 2 is on the far side" in text and "Number 1 is" not in text and "Number 3 is on the floor" in text
    g = whole(graphs.where(text, "place.png", "marked.png"))
    assert g["ask"]["inputs"]["images.image2"] == ["marked", 0] and g["marked"]["inputs"]["image"] == "marked.png"


def test_a_pose_from_words(graphs):
    g = graphs.pose("She waves.", 5)
    assert not broken(g) and "She waves." in g["text"]["inputs"]["prompt"] and g["sample"]["inputs"]["seed"] == 5
    assert "save" not in g and "SaveImage" not in {n["class_type"] for n in g.values()}, "the picture is only read"
    assert g["pose"]["inputs"]["image"] == g["space"]["inputs"]["image"] == ["color", 0]


@pytest.mark.parametrize("seconds, count", [(1, 4), (3, 7), (15, 24)])
def test_small_faces_of_a_clip(graphs, seconds, count):
    who = [("Mara", "woman", "m.png"), ("Ben", "small boy", "b.png")]
    g = whole(graphs.clip_faces(graphs.clip("x", [], ["a.png"], [], seconds, 1376, 736, 7, "x", fast=True), who, "Who is there?", seconds, 7))
    assert g["video"]["inputs"]["images"] == ["face2", 0] and g["face2"]["inputs"]["images"] == ["face1", 0] and g["face1"]["inputs"]["images"] == ["frames", 0]
    assert sum(n["class_type"] == "TextGenerateV2" for n in g.values()) == count == g["face_when"]["inputs"]["count"]
    assert g["face1_text"]["inputs"]["length"] == g["text"]["inputs"]["length"] and "small boy" in g["face2_text"]["inputs"]["prompt"]
    assert g["video"]["inputs"]["audio"] == ["sound", 0], "the sound stays"
