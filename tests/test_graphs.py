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
    ends = {"SaveImage", "SaveVideo", "AnyStudioFound", "AnyStudioDepth"}
    assert not [k for k, n in graph.items() if k not in used and n["class_type"] not in ends], "every part is used"
    return graph


def test_only_installed_picture_models_are_offered(graphs):
    nodes = {"TextEncodeQwenImage21", "Flux3PDDLoader", "PH3ImageConditioning", "MiniMaxH3ImageConditioning"}
    everything = list(graphs.MODELS.values())
    offered = lambda files, nodes: [m["id"] for m in graphs.picture_models(lambda folder: files, nodes)]
    assert offered(everything, nodes) == ["qwen", "klein", "pimage", "h3image"]
    assert offered(everything, nodes - {"Flux3PDDLoader", "MiniMaxH3ImageConditioning"}) == ["qwen", "pimage"]
    assert offered([f for f in everything if f not in (graphs.MODELS["klein_vae"], graphs.MODELS["h3_image_vae"])], nodes) == ["qwen", "pimage"]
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


def test_an_empty_place_is_measured_with_a_man(graphs):
    g = whole(graphs.extract("What is in it?", ["place.png"], empty=True, man=True))
    assert g["found"]["inputs"]["known"] == ["known", 0]
    assert "man" not in whole(graphs.extract("What is in it?", ["place.png"], empty=True))["found"]["inputs"]
    assert g["found"]["inputs"]["man"] == ["man_pose", 0] and g["man_pose"]["inputs"]["image"] == ["man_picture", 0] and g["man_pose"]["inputs"]["fov"] == ["fov", 0]
    assert g["man_text"]["inputs"]["images.image_1"] == ["man_image1", 0] and g["man_image1"]["inputs"]["image"] == ["frame", 0]
    assert sum(n["class_type"] == "CLIPLoader" for n in g.values()) == 1
    assert g["space"]["inputs"]["image"] == ["frame", 0], "the place itself is measured without him"
    assert graphs.extract("What is in it?", ["place.png"], seed=7, empty=True, man=True)["man_sample"]["inputs"]["seed"] == 7, "measuring again is another try"


def test_the_readme_names_every_model_file(graphs):
    with open(os.path.join(ROOT, "README.md"), encoding="utf8") as f:
        text = f.read()
    assert [f for f in graphs.MODELS.values() if f.removesuffix(".safetensors") not in text] == []


def test_a_pose_from_words(graphs):
    g = graphs.pose("She waves.", 5)
    assert not broken(g) and "She waves." in g["text"]["inputs"]["prompt"] and g["sample"]["inputs"]["seed"] == 5
    assert "save" not in g and "SaveImage" not in {n["class_type"] for n in g.values()}, "the picture is only read"
    assert g["pose"]["inputs"]["image"] == g["space"]["inputs"]["image"] == ["color", 0]


def test_a_view_is_measured_with_the_lens_of_its_camera(graphs):
    g = whole(graphs.depth("view.png", {"yaw": 180, "lens": 18}, 2.5))
    assert g["space"]["inputs"]["fov_x_degrees"] == 90 and g["found"]["inputs"]["turn"] == 2.5


def test_a_picture_is_read_for_its_names_or_for_its_camera_in_a_place(graphs):
    names = whole(graphs.extract("What is in it?", ["a.png", "mara.png"], names_only=True))
    assert whole(graphs.extract("What is there?", ["a.png"], 7))["ask"]["inputs"]["sampling_mode.seed"] == 7
    assert {n["class_type"] for n in names.values()} == {"LoadImage", "CLIPLoader", "TextGenerateV2", "LoadMoGeModel", "MoGeInference", "AnyStudioFound"}
    room = whole(graphs.extract("What is in it?", ["a.png"], room=("room.png", "shape.png", {"yaw": 0})))
    assert room["found"]["inputs"]["photo_cam"] == '{"yaw": 0}' and room["shape"]["inputs"]["image"] == "shape.png"
