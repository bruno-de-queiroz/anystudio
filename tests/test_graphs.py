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


def test_a_picture_is_read_for_its_names_or_for_its_camera_in_a_place(graphs):
    names = whole(graphs.extract("What is in it?", ["a.png", "mara.png"], names_only=True))
    assert {n["class_type"] for n in names.values()} == {"LoadImage", "CLIPLoader", "TextGenerateV2", "AnyStudioFound"}
    room = whole(graphs.extract("What is in it?", ["a.png"], room=("room.png", "shape.png", {"yaw": 0})))
    assert room["found"]["inputs"]["photo_cam"] == '{"yaw": 0}' and room["shape"]["inputs"]["image"] == "shape.png"
