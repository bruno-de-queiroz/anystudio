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


def test_a_finishing_pass_works_on_the_finished_picture(graphs):
    g = whole(graphs.picture("A watch", ["a.png"], 1344, 768, 7, "x", "pimage", True, "Edit <image1>: worn"))
    assert g["finish_text"]["inputs"]["images.image_1"] == ["small", 0] and g["save"]["inputs"]["images"] == ["finish_decode", 0]
    assert g["finish_text"]["inputs"]["prompt"] == "Edit <image1>: worn" and g["finish_sample"]["inputs"]["steps"] == 8
    assert g["fast"]["inputs"]["lora_name"] == graphs.MODELS["pimage"], "the first model stays as it is"
    plain, fine = (graphs.picture("x", [], 64, 64, 1, "x", "qwen", f) for f in (False, True))
    assert (plain["sample"]["inputs"]["steps"], fine["sample"]["inputs"]["steps"]) == (5, 8)
    assert fine["fast"]["inputs"]["lora_name"] == graphs.MODELS["picture_fine"] != plain["fast"]["inputs"]["lora_name"]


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


def test_the_empty_place_from_another_camera(graphs):
    turned = whole(graphs.room(["view.png", "place.png"], 1376, 736, 5, "x/room", True))
    assert [turned[k]["inputs"]["image"] for k in ("image1", "image2")] == ["place.png", "view.png"], "AnyAngle wants the good picture first"
    assert turned["fast"]["inputs"]["model"] == ["angle", 0]
    plain = whole(graphs.room(["view.png", "place.png"], 1376, 736, 5, "x/room", False))
    assert plain["image1"]["inputs"]["image"] == "view.png" and "angle" not in plain and "Repair <image1>" in plain["text"]["inputs"]["prompt"]


def test_people_are_painted_one_after_the_other(graphs):
    one = {"prompt": "<image1> and <image2>", "images": ["mara.png"], "figure": "figure.png", "size": (1024, 1024), "part": (10, 20, 410, 420), "box": (.1, .1, .9, 1)}
    for model in graphs.PICTURE:
        g = whole(graphs.people("place.png", [one, {**one, "images": ["ben.png", "hat.png"], "figure": None, "part": (500, 0, 900, 400)}], 1376, 736, 5, "x/picture", model))
        kinds = [n["class_type"] for n in g.values()]
        assert kinds.count("UNETLoader") == kinds.count("VAELoader") == kinds.count("CLIPLoader") == 1, "the model is loaded once"
        assert g["image1"]["inputs"]["image"] == ["fit", 0] and g["image1"]["inputs"]["figure"] == ["figure", 0] and g["image1"]["inputs"]["right"] == 410
        assert g["image1_1"]["inputs"]["image"] == ["paste", 0] == g["paste_1"]["inputs"]["image"], "the second one sees the first"
        assert "figure" not in g["image1_1"]["inputs"] and g["image3_1"]["inputs"]["image"] == "hat.png"
        assert g["save"]["inputs"]["images"] == ["paste_1", 0]
        for t in ("again", "again2"):  # when the figure is left standing: other noise, stronger words, the same models and pictures
            end = g["paste"]["inputs"][t][0]
            assert end.endswith("_" + t) and g[f"text_{t}"]["inputs"]["prompt" if "prompt" in g["text"]["inputs"] else "text"].count("must be gone") == 1
            noise = "noise" if f"noise_{t}" in g else "sample"
            assert g[f"{noise}_{t}"]["inputs"] != g[noise]["inputs"]
        assert "again" not in g["paste_1"]["inputs"], "no figure, nothing to be left"
        g = whole(graphs.people("place.png", [one, {**one, "part": (500, 0, 900, 400)}], 1000, 500, 5, "x/picture", model, {"prompt": "one picture"}))
        assert g["save"]["inputs"]["images"] == ["settle", 0] and g["settle"]["inputs"]["image"] == ["fit", 0], "the place stays as it was"
        assert g["image1_blend"]["inputs"]["image"] == ["paste_1", 0] and g["text_blend"]["inputs"]["prompt"] == "one picture"
        assert g["settle"]["inputs"]["boxes"] == "0.0500,0.1200,0.3700,0.8400;0.5400,0.0800,0.8600,0.8000"
        assert [n["class_type"] for n in g.values()].count("UNETLoader") == (1 if model == "qwen" else 2)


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


def test_h3_paints_everybody_at_once(graphs):
    g = whole(graphs.together("place.png", "<image1> and <image2>", ["mara.png"], 1376, 736, 5, "x/picture", things="lamp.png", figure="figure.png", after="ring.png"))
    assert g["with_things"]["inputs"]["image"] == ["fit", 0] and g["with_figure"]["inputs"]["image"] == ["with_things", 0] == g["best"]["inputs"]["image"]
    assert g["image1"]["inputs"]["image"] == ["with_figure", 0] and g["image2"]["inputs"]["image"] == "mara.png"
    assert g["with_after"]["inputs"]["image"] == ["best", 0] and g["save"]["inputs"]["images"] == ["with_after", 0], "tiny things are laid in last"
    assert [n["class_type"] for n in g.values()].count("UNETLoader") == 1
    noises = {g[g[f"sample{t}"]["inputs"]["noise"][0]]["inputs"]["noise_seed"] for t in ("", "_again", "_again2")}
    assert len(noises) == 3 and g["best"]["inputs"]["again2"] == ["small_again2", 0]
    g = whole(graphs.together("place.png", "a", [], 1376, 736, 5, "x/picture", things="lamp.png"))
    assert "best" not in g and g["save"]["inputs"]["images"] == ["small", 0]
    g = whole(graphs.together("place.png", "a", [], 1376, 736, 5, "x/picture", after="ring.png"))
    assert "sample" not in g and g["with_after"]["inputs"]["image"] == ["fit", 0], "nothing for the model to do"


def test_everybody_is_painted_in_one_pass_with_the_controlnet(graphs):
    g = whole(graphs.guided("place.png", "<image1> <image2>", ["mara.png", "map.png"], "poses.png", "spots.png", 1376, 736, 5, "x/picture"))
    kinds = [n["class_type"] for n in g.values()]
    assert kinds.count("KSampler") == 1 and not [k for k in kinds if k.startswith("AnyStudio")], "one pass, and nothing is laid in"
    control = g["control"]["inputs"]
    assert control["image"] == ["poses", 0] and control["inpaint_image"] == ["place", 0] and control["mask"] == ["new", 0] and g["cache"]["inputs"]["model"] == ["control", 0]
    assert g["image2"]["inputs"]["image"] == "map.png" and g["whole"]["inputs"]["image"] == "place.png" and g["save"]["inputs"]["images"] == ["decode", 0]


def test_h3_follows_poses_with_its_controlnet(graphs):
    g = whole(graphs.posed("place.png", "<image1>, <image2>, <image3>", ["mara.png", "ada.png"], "[]", 1376, 736, 5, "x/picture", things="lamp.png", after="ring.png"))
    text = g["text"]["inputs"]
    assert text["prompt"] == "<Picture 1>, <Picture 2>, <Picture 3>" and g["noise"]["inputs"]["noise_seed"] == 5
    assert [text[f"ref_images.ref_image_{i}"] for i in range(3)] == [["with_things", 0], ["image2", 0], ["image3", 0]]
    assert g["control"]["inputs"]["control_video"] == ["skeleton", 0] and g["skeleton"]["inputs"]["people"] == "[]"
    assert graphs.h3_length(text["length"] / graphs.FPS) == text["length"] > g["result"]["inputs"]["batch_index"]
    assert g["with_after"]["inputs"]["image"] == ["result", 0] and g["save"]["inputs"]["images"] == ["with_after", 0]
    g = whole(graphs.posed("place.png", "a", [], "[]", 1376, 736, 5, "x/picture"))
    assert g["text"]["inputs"]["ref_images.ref_image_0"] == ["image1", 0] and g["save"]["inputs"]["images"] == ["result", 0]


def test_small_faces_are_painted_again_one_by_one(graphs):
    who = [("Mara", "woman", "m.png"), ("Ben", "small boy", "b.png")]
    for model in ("qwen", "klein", "pimage"):
        plain = graphs.picture("x", ["a.png"], 1344, 768, 7, "x", model)
        last = plain["save"]["inputs"]["images"]
        g = whole(graphs.faces(plain, who, "Who is there?", 7))
        assert g["save"]["inputs"]["images"] == ["face2", 0] and g["face2"]["inputs"]["image"] == ["face1", 0] and g["face1"]["inputs"]["image"] == ["face_from", 0]
        assert g["face_from"]["inputs"]["image"] == last and g["face_pose"]["inputs"]["image"] == ["face_from", 0], "without the fourth channel of Qwen's pictures"
        assert [g[f"face{k}_image1"]["inputs"]["name"] for k in (1, 2)] == ["Mara", "Ben"] and g["face2_image2"]["inputs"]["image"] == "b.png"
        assert "small boy" in g["face2_text"]["inputs"]["prompt"] and "Ben" not in g["face2_text"]["inputs"]["prompt"], "a name says nothing to the model"
        assert sum(n["class_type"] == "UNETLoader" and n["inputs"]["unet_name"] == graphs.MODELS["picture"] for k, n in g.items() if k.startswith("face")) == 1, "loaded once"


@pytest.mark.parametrize("seconds, count", [(1, 4), (3, 7), (15, 24)])
def test_small_faces_of_a_clip(graphs, seconds, count):
    who = [("Mara", "woman", "m.png"), ("Ben", "small boy", "b.png")]
    g = whole(graphs.clip_faces(graphs.clip("x", [], ["a.png"], [], seconds, 1376, 736, 7, "x", fast=True), who, "Who is there?", seconds, 7))
    assert g["video"]["inputs"]["images"] == ["face2", 0] and g["face2"]["inputs"]["images"] == ["face1", 0] and g["face1"]["inputs"]["images"] == ["frames", 0]
    assert sum(n["class_type"] == "TextGenerateV2" for n in g.values()) == count == g["face_when"]["inputs"]["count"]
    assert g["face1_text"]["inputs"]["length"] == g["text"]["inputs"]["length"] and "small boy" in g["face2_text"]["inputs"]["prompt"]
    assert g["video"]["inputs"]["audio"] == ["sound", 0], "the sound stays"


def test_klein_gets_a_skeleton_as_big_as_the_picture(graphs):
    size = lambda **more: graphs.picture("a", ["mara.png", "pose.png"], 1856, 1056, 5, "x/picture", "klein", **more)["refs"]["inputs"]["resolution.megapixels"]
    assert (size(), size(pose=True)) == (1.0, 1.869), "it puts things where the reference has them"
