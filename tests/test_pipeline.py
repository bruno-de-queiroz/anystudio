"""The workflow inside the AnyStudio Picture node. Nothing runs here: golden.json holds the workflows that the code before the node sent, and they are compared part by part."""
import asyncio
import importlib
import json
import os
import sys
import types
from concurrent.futures import ThreadPoolExecutor

import pytest

from comfy import broken
from shape import same

HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(HERE, "golden.json"), encoding="utf8") as f:
    GOLDEN = json.load(f)
P = "Paint <image1> like <image2> and <image3>"
MODELS = ("qwen", "klein", "pimage")


@pytest.fixture(scope="module")
def pl(pack):
    return pack.pipeline


@pytest.fixture(scope="module")
def have(pack):
    return set(pack.graphs.MODELS.values())


def L(name):
    """A picture that comes from outside, as the link the node gets."""
    from anystudio.pipeline import Outside
    return Outside([f"load:{name}", 0])


def files(n):
    return [L(f"r{i}.png") for i in range(1, n + 1)]


def old(name):
    g = json.loads(json.dumps(GOLDEN[name]))
    for n in g.values():
        if n["class_type"] == "TextEncodeQwenImage21":  # this one also reads all pictures for a negative text that nothing uses
            n["class_type"] = "AnyStudioText"
            assert n["inputs"].pop("negative_prompt") == ""
    return g


def quicker(g, model="qwen"):
    """The model that paints first has the quicker attention, the parts after it do not."""
    if model == "qwen":
        g["quick"] = {"class_type": "ModelAttentionBackend", "inputs": {"model": ["unet", 0], "attention": "comfy kitchen attention"}}
        g["fast"]["inputs"]["model"] = ["quick", 0]
    return g


def eight_steps(g):
    """A difference the design asks for: Qwen takes the 8 step LoRA whenever it is there. Before, only characters did."""
    from anystudio.graphs import MODELS as M
    g["fast"]["inputs"]["lora_name"] = M["picture_fine"]
    g["sample"]["inputs"]["steps"] = 8
    return g


@pytest.mark.parametrize("fine", [False, True])
@pytest.mark.parametrize("count", [0, 3])
@pytest.mark.parametrize("model", MODELS)
def test_a_picture_is_made_as_before(pl, have, model, count, fine):
    before = old(f"picture/{model}/{count}{'/fine' if fine else ''}")
    if model == "qwen" and not fine:
        eight_steps(before)
    same(pl.build(model, P, 1344, 768, 7, files(count), have=have), quicker(before, model))


@pytest.mark.parametrize("what", ["people", "object", "new", "drawn_people", "drawn_object"])
@pytest.mark.parametrize("model", MODELS)
def test_lifelike_is_the_second_pass_as_before(pl, have, model, what):
    drawn, kind = what.startswith("drawn_"), what.removeprefix("drawn_")
    prompt = "A lamp, brand new" if kind == "new" else "A thing"
    same(pl.build(model, prompt, 1344, 768, 7, files(1), lifelike="object" if kind == "new" else kind, drawn=drawn, have=have), quicker(old(f"finish/{model}/{what}"), model))


@pytest.mark.parametrize("model", MODELS)
def test_a_skeleton_as_reference_as_before(pl, have, model):
    before = old(f"pose/{model}")
    if model == "qwen":
        eight_steps(before)
    g = pl.build(model, P, 1856, 1056, 5, files(2), drawn_pose=True, have=have)
    same(g, quicker(before, model))
    if model == "klein":
        assert g[0]["refs"]["inputs"]["resolution.megapixels"] == 1.869, "it puts things where the reference has them"
        assert pl.build(model, P, 1856, 1056, 5, files(2), have=have)[0]["refs"]["inputs"]["resolution.megapixels"] == 1.0


FACES = json.dumps([{"name": "Mara", "what": "woman", "face": 1}, {"name": "Ben", "what": "small boy", "face": 2}])
PICTURES = lambda: {1: L("m.png"), 2: L("b.png")}


@pytest.mark.parametrize("model", MODELS)
def test_faces_are_painted_again_as_before(pl, have, model):
    g = pl.build(model, "x", 1344, 768, 7, files(1), faces=FACES, face_images=PICTURES(), have=have)
    same(g, quicker(old(f"faces/{model}"), model))
    loaded = [n for k, n in g[0].items() if k.startswith("face") and n["class_type"] == "UNETLoader"]
    assert len(loaded) == 1, "loaded once"
    assert "small boy" in g[0]["face2_text"]["inputs"]["prompt"] and "Ben" not in g[0]["face2_text"]["inputs"]["prompt"], "a name says nothing to the model"


@pytest.mark.parametrize("view", [True, False])
def test_only_what_is_new_is_painted_over(pl, have, view):
    knobs, prompt = ({"view": L("view.png")}, "") if view else ({"images": files(1)}, "Paint <image1>.")
    images = [L("view.png"), L("place.png")] if view else [L("place.png"), *files(1)]
    g = pl.build("qwen", prompt, 1920, 1088, 5, place=L("place.png"), spots=L("spots.png"), have=have, **knobs)[0]
    text = g["text"]["inputs"]
    assert [text[f"images.image_{n}"] for n in (1, 2)] == images and text["prompt"] == (prompt or pl.REPAIR)
    assert text["resolution"] == 1445 and g["sample"]["inputs"]["steps"] == 25 and g["cache"]["inputs"]["model"] == ["quick", 0]
    assert g["sample"]["inputs"]["latent_image"] == ["size", 0] and g["size"]["inputs"] == {"samples": ["known", 0], "mask": ["wider", 0]}
    assert g["sample"]["inputs"]["denoise"] == (1 if view else 0.9)
    assert g["known"]["inputs"]["pixels"] == images[0] and g["new"]["inputs"]["image"] == L("spots.png")
    with pytest.raises(ValueError, match="needs place"):
        pl.build("qwen", "", 640, 480, 1, view=L("v"), have=have)


def test_without_control_nothing_of_the_spots_is_kept(pl, have):
    g = pl.build("qwen", "Remove the chair", 1344, 768, 5, place=L("place.png"), spots=L("spots.png"), control=0, have=have)[0]
    assert (g["sample"]["inputs"]["denoise"], g["sample"]["inputs"]["sampler_name"]) == (1.0, "dpmpp_2m_sde")
    assert g["size"]["inputs"]["mask"] == ["wider", 0]


def test_the_things_of_a_place_are_painted_close_up(pl):
    stove, table = [.193, .431, .125, .149], [.602, .425, .095, .12]
    assert pl.close_ups([table, stove], 1344, 768) == [(184, 229, 319), (751, 251, 243)], "the largest first"
    assert pl.close_ups([stove, [.21, .45, .05, .05]], 1344, 768) == [(184, 229, 319)], "a pot on the stove is in its square"
    assert pl.close_ups([[0, .1, .9, .9]], 1344, 768) == [], "what is large is sharp"
    assert pl.close_ups([[0, 0, .05, .05]], 1344, 768) == [(0, 0, 192)]
    g, end = pl.sharp("room.png", [stove, table], 1344, 768, 5)
    assert [g["large"]["inputs"][k] for k in ("width", "height")] == [4032, 2304] and end == ["thing2_back", 0]
    assert g["thing2_back"]["inputs"]["destination"] == g["thing2_part"]["inputs"]["image"] == ["thing1_back", 0]
    assert g["thing1_part"]["inputs"] == {"image": ["large", 0], "x": 552, "y": 687, "width": 957, "height": 957}
    assert [n["class_type"] for n in g.values()].count("UNETLoader") == 1


def test_one_pass_with_the_controlnet_as_before(pl, have):
    g = pl.build("qwen", "<image1> <image2>", 1376, 736, 5, [L("mara.png"), L("map.png")], poses=L("poses.png"), place=L("place.png"), spots=L("spots.png"), have=have)
    same(g, quicker(old("guided")))


@pytest.mark.parametrize("count", [0, 2, 9])
def test_h3_follows_poses_as_before(pl, have, count):
    before = old(f"posed/{count}")
    # the poses come in as a picture; before, the part that draws them was inside
    before["skeleton"] = {"class_type": "LoadImage", "inputs": {"image": "poses"}}
    same(pl.build("pimage", "<image1> <image2> <image3>", 1376, 736, 5, files(count), poses=L("poses"), place=L("place.png"), have=have), before)


def test_reading_a_pose_from_words_is_as_before(pack):
    assert json.loads(json.dumps(pack.graphs.pose("She waves.", 5))) == old("words-pose")


def kinds(g):
    return [n["class_type"] for n in g.values()]


def test_poses_alone_or_with_the_place(pl, have):
    build = lambda **knobs: pl.build("qwen", "x", 640, 480, 1, poses=L("p"), have=have, **knobs)[0]
    for knobs in ({}, {"place": L("a")}, {"spots": L("b")}):
        g = build(**knobs)
        assert g["control"]["inputs"]["image"] == L("p") and "inpaint_image" not in g["control"]["inputs"] and "place" not in g
    assert build(control=.55)["control"]["inputs"]["strength"] == .55
    assert pl.build("pimage", "x", 640, 480, 1, poses=L("p"), control=.5, have=have)[0]["control"]["inputs"]["strength"] == .6, "half of the tried 1.2"
    g = pl.build("pimage", "x", 640, 480, 1, files(2), poses=L("p"), have=have)[0]
    assert g["text"]["inputs"]["ref_images.ref_image_0"] == L("r1.png") and "place" not in g, "without a place the references come first"
    plain = pl.build("klein", "x", 640, 480, 1, have=have)[0]
    assert pl.build("klein", "x", 640, 480, 1, poses=L("p"), place=L("a"), spots=L("b"), have=have)[0] == plain, "Klein has no ControlNet"


def test_a_room_follows_its_depth_picture(pack, pl, have):
    g = pl.build("qwen", "<image1>", 1856, 1056, 5, [L("blocks.png")], depth=L("depth.png"), have=have)[0]
    control = g["control"]["inputs"]
    assert (control["image"], control["strength"], control["end_percent"]) == (L("depth.png"), .9, 0.6)
    assert g["cache"]["inputs"]["model"] == ["shift", 0] and g["shift"]["inputs"]["model"] == ["control", 0]
    assert g["text"]["inputs"]["resolution"] == 1024 and g["sample"]["inputs"]["latent_image"] == ["size", 0], "painted from nothing, and large references make a large picture foggy"
    assert g["sample"]["inputs"]["sampler_name"] == "dpmpp_2m_sde" and "inside" not in g
    told = pl.build("qwen", "It shows {inside}", 640, 480, 5, [L("blocks.png"), L("hall.png")], depth=L("depth.png"), have=have)[0]
    assert told["inside"]["inputs"]["images.image1"] == L("hall.png") and told["text"]["inputs"]["prompt"] == ["text_inside", 0]
    assert told["text_inside"]["inputs"]["replace"] == ["inside", 0]
    behind = pl.build("qwen", "It shows {inside}", 640, 480, 5, [L("wall.png")], depth=L("depth.png"), room=L("hall.png"), late_words="Late", have=have)[0]
    assert behind["inside"]["inputs"]["images.image1"] == L("hall.png") and L("hall.png") not in behind["late"]["inputs"].values(), "what the panorama has there is only read"
    both = pl.build("qwen", "Seen: {inside}, outside {outside}", 640, 480, 5, [L("hall.png")], depth=L("depth.png"), late_words="Late {outside}", have=have)[0]
    assert both["text"]["inputs"]["prompt"] == ["text_outside", 0] and both["text_outside"]["inputs"]["string"] == ["text_inside", 0]
    assert both["late_outside"]["inputs"]["string"] == "Late {outside}"
    far = pl.build("qwen", "On {ground}: {far: a village}", 640, 480, 5, [L("hall.png")], depth=L("depth.png"), room=L("there.png"), late_words="Late {far: a village}", have=have)[0]
    assert "a village" in far["far"]["inputs"]["prompt"] and "images.image1" not in far["far"]["inputs"], "it is thought up from the words alone"
    assert far["late_far"]["inputs"]["find"] == "{far: a village}" and far["ground"]["inputs"]["images.image1"] == L("hall.png"), "the ground is the one of the photo"
    late = pl.build("qwen", "A room. {inside}", 640, 480, 5, [L("hall.png"), L("shelf.png")], depth=L("depth.png"), late_words="Still {inside}", have=have)[0]
    assert late["late"]["inputs"]["images.image_1"] == L("hall.png") and late["late"]["inputs"]["images.image_2"] == L("shelf.png")
    assert not any(k.startswith("images.") for k in late["text"]["inputs"]), "the words alone, so that no camera of a picture wins"
    assert late["begin"]["inputs"]["positive"] == ["both", 0] and late["both"]["inputs"] == {"conditioning_1": ["late", 0], "conditioning_2": ["text", 0]}
    begin, middle, end = (late[k]["inputs"] for k in ("begin", "middle", "sample"))
    assert middle["latent_image"] == ["begin", 0] and end["latent_image"] == ["middle", 0] and middle["positive"] == end["positive"] == ["late", 0]
    assert begin["end_at_step"] == middle["start_at_step"] and middle["end_at_step"] == end["start_at_step"] and len({x["noise_seed"] for x in (begin, middle, end)}) == 3, "the same noise twice makes it grainy"
    assert [x["return_with_leftover_noise"] for x in (begin, middle, end)] == ["enable", "enable", "disable"]
    assert late[end["model"][0]]["inputs"]["model"] == ["free", 0] and late["free"]["inputs"] == {"model": ["fast", 0], "shift": 3.0}, "without the ControlNet its cache works"
    assert sum(pack.parts.costs(late)[k] for k in ("begin", "middle", "sample")) == end["steps"]
    with pytest.raises(ValueError, match="depth"):
        pl.build("klein", "x", 640, 480, 1, depth=L("d"), have=have)
    with pytest.raises(ValueError, match="models/model_patches"):
        pl.build("qwen", "x", 640, 480, 1, depth=L("d"), have=have - {pl.MODELS["picture_control"]})


def test_a_picture_that_is_painted_over_keeps_its_size(pl, have):
    fine = json.dumps([{"name": pl.MODELS["picture_fine"], "on": True, "strength": 1.0}])
    g = pl.build("qwen", "<image1> <image2>", 1920, 1088, 5, [L("face.png")], place=L("cast.png"), loras=fine, have=have)[0]
    text = g["text"]["inputs"]
    assert (text["images.image_1"], text["images.image_2"], text["resolution"]) == (L("cast.png"), L("face.png"), 1445)
    assert g["sample"]["inputs"]["steps"] == pl.FULL["qwen"] and not any("Lora" in n["class_type"] for n in g.values() if isinstance(n, dict)), "a speed LoRA leaves what is under it"


def test_each_knob_that_is_off_leaves_its_step_out(pl, have):
    plain = pl.build("klein", "x", 640, 480, 1, have=have)
    for knobs in ({"lifelike": "off"}, {"layout": "single"}, {"faces": ""}, {"faces": "[]"}, {"loras": ""}, {"loras": "[]"}, {"drawn": True}):
        assert pl.build("klein", "x", 640, 480, 1, have=have, **knobs) == plain
    on = pl.build("klein", "x", 640, 480, 1, lifelike="place", have=have)[0]
    assert set(plain[0]) < set(on) and "finish_sample" in on and "a real place" in on["finish_text"]["inputs"]["prompt"]
    for kind in ("people", "object", "place"):
        photo, drawn = pl.lifelike_words(kind, False, ""), pl.lifelike_words(kind, True, "")
        assert "unretouched photograph" in photo and "Not a photograph" in drawn


def test_layouts_add_their_sentence(pl):
    assert pl.words("qwen", "A fox.", "single") == "A fox."
    assert pl.words("qwen", "A fox.", "turntable") == f"A fox. {pl.SIX}" and pl.words("qwen", "", "grid") == pl.ROWS
    with pytest.raises(ValueError, match="layout"):
        pl.words("qwen", "x", "round")


@pytest.mark.parametrize("model, named", [("qwen", "<image1> <image2>"), ("klein", "<ref_image_0> <ref_image_1>"), ("pimage", "<Picture 1> <Picture 2>")])
def test_each_model_gets_its_own_names_for_pictures(pl, have, model, named):
    g = pl.build(model, "<image1> <image2>", 64, 64, 1, files(2), have=have)[0]
    assert (g["text"]["inputs"].get("prompt") or g["text"]["inputs"]["text"]) == named == pl.words(model, "<image1> <image2>")


def test_the_words_of_a_view(pl):
    assert pl.words("qwen", view=True) == pl.REPAIR and pl.words("qwen", "mine", view=True) == "mine"


def test_missing_files_leave_their_part_out(pl, pack, have):
    M = pack.graphs.MODELS
    without = lambda *names: have - {M[n] for n in names}
    build = lambda model, there, **knobs: pl.build(model, "x", 640, 480, 1, have=there, **knobs)[0]
    g = build("qwen", without("picture_control"), poses=L("p"), place=L("a"), spots=L("b"))
    assert "control" not in g and "new" not in g and g["cache"]["inputs"]["model"] == ["fast", 0]
    g = build("qwen", without("picture_fine"))
    assert g["fast"]["inputs"]["lora_name"] == M["picture_fast"] and g["sample"]["inputs"]["steps"] == 5
    g = build("qwen", without("picture_fine", "picture_fast"))
    assert "fast" not in g and g["sample"]["inputs"]["steps"] == 25 and g["cache"]["inputs"]["model"] == ["quick", 0]
    assert "finish_sample" not in build("klein", without("picture_fine"), lifelike="people")
    faces = {"faces": FACES, "face_images": PICTURES()}
    for part in pack.graphs.FACES:
        assert "face1" not in build("klein", without(part), **faces)
    assert "face1" in build("klein", have, **faces)
    g = build("klein", without("klein_fast"))
    assert "fast" not in g and g["sigmas"]["inputs"]["steps"] == 16
    for part in pl.H3_PARTS:
        g = build("pimage", without(part), poses=L("p")) if part != "h3_control" else build("pimage", without(part), poses=L("p"), place=L("a"))
        assert "control" not in g and g["unet"]["inputs"]["unet_name"] == M["h3_frames"], "without its ControlNet P-Image paints as always"
    assert build("pimage", without("h3_refs_fast"), poses=L("p"))["sigmas"]["inputs"]["steps"] == 20


@pytest.mark.parametrize("model, part, folder", [("qwen", "picture", "diffusion_models"), ("qwen", "picture_vae", "vae"), ("klein", "klein_clip", "text_encoders"),
                                                 ("pimage", "h3_frames", "diffusion_models")])
def test_a_missing_model_is_named(pl, pack, have, model, part, folder):
    name = pack.graphs.MODELS[part]
    with pytest.raises(ValueError, match=f"{name}.*models/{folder}"):
        pl.build(model, "x", 640, 480, 1, have=have - {name})


def loras(*items):
    return json.dumps([dict(zip(("name", "on", "strength"), i)) for i in items])


def chain(g, end):
    """The LoRAs from the model up to the link `end`: (file, strength)."""
    out = []
    while g[end[0]]["class_type"] in ("LoraLoaderModelOnly", "Flux3PDDLoader"):
        i = g[end[0]]["inputs"]
        out.append((i.get("lora_name") or i.get("pdd_name"), i.get("strength_model", i.get("lora_strength"))))
        end = i["model"]
    assert g[end[0]]["class_type"] in ("UNETLoader", "ModelAttentionBackend")
    return out[::-1]


def test_loras_in_their_order_off_and_strength(pl, pack, have):
    M = pack.graphs.MODELS
    there = have | {"a.safetensors", "sub/b.safetensors"}
    fine, fast = M["picture_fine"], M["picture_fast"]
    qwen = lambda text, **knobs: pl.build("qwen", "x", 640, 480, 1, loras=text, have=there, **knobs)[0]
    g = qwen(loras(("sub/b.safetensors", True, .5), (fine, True, .8), ("a.safetensors", True, -1)))
    assert chain(g, g["cache"]["inputs"]["model"]) == [("sub/b.safetensors", .5), (fine, .8), ("a.safetensors", -1)] and g["sample"]["inputs"]["steps"] == 8
    g = qwen(loras(("a.safetensors",)))  # what the list does not name keeps its usual place
    assert chain(g, g["cache"]["inputs"]["model"]) == [(fine, 1), ("a.safetensors", 1)]
    g = qwen(loras((fast,)))
    assert chain(g, g["cache"]["inputs"]["model"]) == [(fast, 1)] and g["sample"]["inputs"]["steps"] == 5, "one speed LoRA, not both"
    g = qwen(loras((fine, False), ("gone.safetensors",), ("a.safetensors", False)))
    assert chain(g, g["cache"]["inputs"]["model"]) == [] and g["sample"]["inputs"]["steps"] == 25
    g = qwen(loras(("a.safetensors",)), poses=L("p"))
    assert g["cache"]["inputs"]["model"] == ["control", 0] and len(chain(g, g["control"]["inputs"]["model"])) == 2, "LoRAs, ControlNet, cache"
    g = qwen(loras(("a.safetensors",)), view=L("v"), place=L("a"))
    assert [f for f, _ in chain(g, g["cache"]["inputs"]["model"])] == ["a.safetensors"]
    # lifelike and faces keep their own setup
    g = qwen(loras((fine, False), ("a.safetensors",)), lifelike="people", faces=FACES, face_images=PICTURES())
    assert g["finish_sample"]["inputs"]["steps"] == 8 and g["face1_sample"]["inputs"]["steps"] == 5 and g["face_fast"]["inputs"]["lora_name"] == fast


def test_klein_without_its_speed_lora(pl, pack, have):
    M = pack.graphs.MODELS
    there = have | {"a.safetensors"}
    g = pl.build("klein", "x", 640, 480, 1, loras=loras(("a.safetensors",)), have=there)[0]
    assert chain(g, g["shift"]["inputs"]["model"]) == [(M["klein_fast"], 1), ("a.safetensors", 1)] and g["sample"]["inputs"]["sigmas"] == ["fast", 1]
    g = pl.build("klein", "x", 640, 480, 1, loras=loras(("a.safetensors",), (M["klein_fast"], False)), have=there)[0]
    assert "shift" not in g and g["sigmas"]["inputs"] == {"model": ["lora1", 0], "scheduler": "simple", "steps": 16, "denoise": 1}
    assert g["sampler"]["inputs"]["sampler_name"] == "euler" and g["guider"]["inputs"]["model"] == ["lora1", 0] and g["sample"]["inputs"]["sigmas"] == ["sigmas", 0]


def test_p_image_has_other_loras_when_it_follows_poses(pl, pack, have):
    M = pack.graphs.MODELS
    both = loras((M["pimage"], True, .9), (M["h3_refs_fast"], True, .7))
    g = pl.build("pimage", "x", 640, 480, 1, loras=both, have=have)[0]
    assert chain(g, g["shift"]["inputs"]["model"]) == [(M["pimage"], .9)]
    g = pl.build("pimage", "x", 640, 480, 1, loras=both, poses=L("p"), have=have)[0]
    assert chain(g, g["shift"]["inputs"]["model"]) == [(M["h3_refs_fast"], .7)] and g["sigmas"]["inputs"]["steps"] == 8
    g = pl.build("pimage", "x", 640, 480, 1, loras=loras((M["h3_refs_fast"], False)), poses=L("p"), have=have)[0]
    assert chain(g, g["shift"]["inputs"]["model"]) == [] and g["sigmas"]["inputs"]["steps"] == 20 and g["sampler"]["inputs"]["sampler_name"] == "res_multistep"


def test_what_the_app_lists_for_each_model(pl, pack, have):
    M = pack.graphs.MODELS
    assert [(x["name"], x["role"], x.get("with")) for x in pl.loras("qwen", have)] == [(M["picture_fine"], "speed", None)]
    assert [x["name"] for x in pl.loras("klein", have)] == [M["klein_fast"]]
    assert [(x["role"], x.get("with")) for x in pl.loras("pimage", have)] == [("model", None), ("speed", "poses")]
    assert [x["there"] for x in pl.loras("klein", set())] == [False]
    assert pl.capabilities("klein") == {"poses": False, "place": False, "view": False, "steps": [8, 16]}


@pytest.mark.parametrize("knobs, message", [
    ({"loras": "{"}, "not JSON"), ({"loras": '{"name": "a"}'}, "must be a list"), ({"loras": "[1]"}, "needs a name"), ({"loras": '[{"name": ""}]'}, "needs a name"),
    ({"loras": '[{"name": "a", "on": 1}]'}, "true or false"), ({"loras": '[{"name": "a", "strength": "1"}]'}, "must be a number"), ({"loras": '[{"name": "a", "strength": NaN}]'}, "must be a number"),
    ({"faces": "x"}, "not JSON"), ({"faces": "{}"}, "must be a list"), ({"faces": '[{"name": "Mara"}]'}, "what they are"),
    ({"faces": '[{"name": "Mara", "what": "woman", "face": 7}]'}, "from 1 to 6"), ({"faces": json.dumps([{"name": "a", "what": "b"}] * 7)}, "at most 6"),
    ({"faces": '[{"name": "Mara", "what": "woman", "face": 3}]'}, "connect a picture to face3"),
    ({"lifelike": "very"}, "lifelike"), ({"layout": "round"}, "layout"), ({"view": ["v", 0]}, "needs place"), ({"images": [["a", 0]] * 17}, "at most 16"),
])
def test_bad_input_says_what_is_wrong(pl, have, knobs, message):
    with pytest.raises(ValueError, match=message):
        pl.build("qwen", "x", 640, 480, 1, have=have, **knobs)


def test_only_qwen_paints_from_another_camera(pl, have):
    for model in ("klein", "pimage"):
        with pytest.raises(ValueError, match="Only Qwen"):
            pl.build(model, "x", 640, 480, 1, view=L("v"), place=L("a"), have=have)
    with pytest.raises(ValueError, match="model must be"):
        pl.build("none", "x", 640, 480, 1, have=have)


def node(pack, unique_id="7", **knobs):
    """What the node gives back for links and knobs."""
    knobs = {"model": "qwen", "prompt": "x", "width": 640, "height": 480, "seed": 1, **knobs}
    return pack.AnyStudioPicture().make(unique_id=unique_id, **knobs)


EVERYTHING = dict(image1=["1", 0], image2=["2", 0], poses=["3", 0], place=["place", 0], spots=["5", 0], lifelike="people",
                  faces='[{"name": "Mara", "what": "woman", "face": 2}]', face2=["face1", 0])


@pytest.mark.parametrize("model", MODELS)
def test_the_node_expands_into_its_own_parts(pack, comfy, model):
    out = node(pack, "7", model=model, **EVERYTHING)
    g, (link,) = out["expand"], out["result"]
    assert all(k.startswith("7.") for k in g) and link[0] in g
    outside = {v[0] for n in g.values() for v in n["inputs"].values() if isinstance(v, list) and v[0] not in g}
    # a picture from outside keeps its id, also when a part inside is called the same
    assert outside == {"1", "2", "face1"} | (set() if model == "klein" else {"place"}) | ({"3"} if model != "klein" else set()) | ({"5"} if model == "qwen" else set())
    assert not broken({**g, **{k: {"inputs": {}} for k in outside}})
    other = node(pack, "7", model=model, **{**EVERYTHING, "seed": 2, "prompt": "something else"})["expand"]
    assert list(other) == list(g), "the ids stay, so ComfyUI keeps the models"
    loaders = lambda x: {k: n for k, n in x.items() if "Loader" in n["class_type"]}
    assert loaders(other) == loaders(g) and loaders(g)


def test_the_node_has_the_inputs_of_the_design(pack, comfy):
    types_ = pack.AnyStudioPicture.INPUT_TYPES()
    optional = types_["optional"]
    assert all(optional[n][1]["rawLink"] for n in [*(f"image{i}" for i in range(1, 17)), *(f"face{i}" for i in range(1, 7)), "poses", "place", "spots", "view"])
    assert types_["required"]["model"][0] == [*MODELS, "h3image"] and types_["hidden"] == {"unique_id": "UNIQUE_ID"}
    before = pack.AnyStudioPicture.IS_CHANGED()
    comfy.models = [*pack.graphs.MODELS.values(), "new.safetensors"]
    assert pack.AnyStudioPicture.IS_CHANGED() != before, "a LoRA that is added is used"
    shown = [name for name, part in pack.NODE_CLASS_MAPPINGS.items() if not part.DEV_ONLY]
    assert shown == ["AnyStudio", "AnyStudioPicture", "AnyStudioClip", "AnyStudioUnwrap", "AnyStudioWrap"]


COMFY = os.environ.get("ANYSTUDIO_COMFYUI", os.path.dirname(os.path.dirname(os.path.dirname(HERE))))


@pytest.mark.skipif(not os.path.isfile(os.path.join(COMFY, "comfy_execution", "caching.py")), reason="ComfyUI is not here")
def test_comfyui_keeps_the_loaded_models_for_another_seed_and_prompt(pack, comfy, monkeypatch):
    """ComfyUI's own caching classes, with stand-ins for the parts that need torch."""
    def module(name, **parts):
        m = types.ModuleType(name)
        vars(m).update(parts)
        monkeypatch.setitem(sys.modules, name, m)
        return m

    class Any:
        @classmethod
        def INPUT_TYPES(cls):
            return {}

    class Classes(dict):
        def __missing__(self, key):
            return Any

    monkeypatch.setattr(sys, "dont_write_bytecode", True)  # nothing is written into ComfyUI
    module("torch")
    module("nodes", NODE_CLASS_MAPPINGS=Classes())
    for name in ("comfy", "comfy.comfy_types"):
        module(name, __path__=[])
    module("comfy.comfy_types.node_typing", ComfyNodeABC=Any, InputTypeDict=dict, InputTypeOptions=dict)
    module("comfy.model_patcher", is_model_patcher_output=lambda x: False)
    module("comfy.system_memory", virtual_memory_available=lambda: 0)
    module("comfy_api.internal", _ComfyNodeInternal=type("Internal", (), {}))
    sys.modules["comfy_api"].__dict__.setdefault("internal", sys.modules["comfy_api.internal"])
    monkeypatch.setattr(sys.modules["comfy_api.latest"], "_io", None, raising=False)
    for name in list(sys.modules):
        if name.startswith("comfy_execution"):
            monkeypatch.delitem(sys.modules, name)
    module("comfy_execution", __path__=[os.path.join(COMFY, "comfy_execution")])
    module("comfy_execution.cache_provider", **dict.fromkeys(["_get_cache_providers", "CacheValue", "_contains_self_unequal", "_logger"]), _has_cache_providers=lambda: False)
    caching = importlib.import_module("comfy_execution.caching")
    graph = importlib.import_module("comfy_execution.graph")

    class Unchanged:
        async def get(self, node_id):
            return False

    def job(seed, prompt):
        inside = node(pack, "7", seed=seed, prompt=prompt, image1=["1", 0])["expand"]
        prompt_ = graph.DynamicPrompt({"1": {"class_type": "LoadImage", "inputs": {"image": "a.png"}}, "7": {"class_type": "AnyStudioPicture", "inputs": {"seed": seed}}})
        for k, n in inside.items():
            prompt_.add_ephemeral_node(k, n, "7", "7")
        return prompt_, list(inside)

    async def run(cache, seed, prompt):
        dynprompt, ids = job(seed, prompt)
        await cache.set_prompt(dynprompt, ["1", "7"], Unchanged())
        sub = await cache.ensure_subcache_for("7", ids)
        sub.clean_unused()
        kept = {k for k in ids if await cache.get(k) is not None}
        for k in ids:
            await cache.set(k, k)
        return kept

    async def twice(cache):
        assert await run(cache, 1, "one") == set()
        return await run(cache, 2, "two")

    for cache in (caching.HierarchicalCache(caching.CacheKeySetInputSignature), caching.LRUCache(caching.CacheKeySetInputSignature, max_size=50)):
        with ThreadPoolExecutor(1) as alone:  # the browser tests leave an event loop running in this thread
            kept = alone.submit(asyncio.run, twice(cache)).result()
        assert {"7.unet", "7.fast", "7.cache", "7.clip", "7.vae", "7.size"} <= kept and not {"7.sample", "7.decode", "7.text"} & kept


@pytest.mark.parametrize("model, inputs", [
    ("qwen", {}), ("qwen", {"view": ["v", 0], "place": ["p", 0]}), ("qwen", {"poses": ["p", 0]}), ("klein", {}), ("pimage", {}), ("pimage", {"poses": ["p", 0]})])
def test_naming_every_usual_lora_changes_nothing(pl, have, model, inputs):
    named = json.dumps([{"name": x["name"], "on": True, "strength": 1} for x in pl.loras(model, have)])
    one, other = (pl.build(model, "x", 640, 480, 1, loras=text, have=have, **inputs) for text in ("", named))
    assert one == other


def test_h3_image_redraws_its_first_picture(pl, have):
    g, end = pl.build("h3image", "Redraw <image1> with <image2>.", 1856, 1056, 5, [L("view.png"), L("mara.png")], have=have)
    text = g["text"]["inputs"]
    assert text["prompt"] == "Redraw <Picture 1> with <Picture 2>." and (text["width"], text["height"]) == (1856, 1056)
    assert [text[f"images.image_{n}"] for n in (1, 2)] == [L("view.png"), L("mara.png")]
    assert [g["sample"]["inputs"][k] for k in ("steps", "cfg", "sampler_name", "scheduler", "seed", "denoise")] == [6, 1, "euler", "simple", 5, 1]
    assert g["sample"]["inputs"]["latent_image"] == ["text", 1] and pl.loras("h3image", have) == []
    mine = json.dumps([{"name": "own.safetensors", "on": True, "strength": 0.5}])
    assert "LoraLoaderModelOnly" in {n["class_type"] for n in pl.build("h3image", "x", 640, 480, 1, loras=mine, have=have | {"own.safetensors"})[0].values()}


def test_the_words_name_the_surfaces_that_are_seen(pl):
    said = "The walls are teal, wood. The mouldings are cream, wood. The floor is oak, smooth. The ceiling is white."
    assert pl.told("a {made: walls, floor} b", said) == "a The walls are teal, wood. The floor is oak, smooth. b"
    named = lambda things: pl.told("a {things: In <image1> stand:} b", said, things)
    assert named("a green sofa, a plant.") == "a In <image1> stand: a green sofa, a plant. b"
    assert named("None") == named("Nothing stands here.") == named("") == "a  b" and named("nordic chair") == "a In <image1> stand: nordic chair. b"
    outside = lambda things: pl.told("a {if water: The water has ripples.} {things: There stand:} b", said, things)
    assert outside("Yes\n\nlighthouse, rocks, sea, wooden deck.") == "a The water has ripples. There stand: lighthouse, rocks. b"
    assert outside("Water: no\nThings: Trees, post") == "a  There stand: Trees, post. b" and outside("No.") == outside("yes\nnone").replace("The water has ripples.", "") == "a   b"
    assert pl.told("a {made: walls} b", "") == "a  b" and pl.told("{pose}", said) == "{pose}"


def test_the_pictures_are_read_once(pack, comfy, monkeypatch):
    class Stock:
        """As the node of ComfyUI does it."""
        @classmethod
        def execute(cls, clip, prompt, negative_prompt, vae, resolution, images):
            read = lambda text: clip.encode_from_tokens_scheduled(clip.tokenize(text, images=list(images), prevent_empty_text=True))
            return types.SimpleNamespace(args=(read(prompt), read(negative_prompt), "size"))

    monkeypatch.setitem(sys.modules["nodes"].NODE_CLASS_MAPPINGS, "TextEncodeQwenImage21", Stock)
    clip = types.SimpleNamespace(tokenize=lambda text, images, **more: (text, images), encode_from_tokens_scheduled=lambda tokens: [tokens])
    read = lambda text: pack.AnyStudioText().read(clip, "vae", text, 1024, **{"images.image_1": "a"})
    assert read("A fox") == ([("A fox", ["images.image_1"])], []) and read("")[0] == [("", ["images.image_1"])]


def test_every_way_to_paint_says_its_steps(pack, comfy):
    for knobs in ({}, {"model": "klein"}, {"model": "pimage"}, {"model": "h3image"}, EVERYTHING):
        steps = (node(pack, **knobs), comfy.told[-1][1]["steps"])[1]
        assert "7.sample" in steps and all(seconds > 0 for seconds in steps.values())
    assert {"7.finish_sample", "7.face1_sample"} <= set(steps)


ADD = "Add the person from <image2> to <image1>. {pose} Keep the room."
CROWD = json.dumps([{"at": [600, 200, 300, 400], "words": ADD}, {"at": [0, 0, 1920, 1088], "words": "Only the face."}])


def drawn(*without):
    return {k: L(f"{k}.png") for k in ("look1", "lines1", "body1", "look2", "lines2") if k not in without}


def test_people_are_painted_one_after_the_other(pl, have):
    g, end = pl.build("qwen", "", 1920, 1088, 7, place=L("place.png"), people=CROWD, people_images=drawn(), have=have)
    first, second = (g[f"person{k}_back"]["inputs"] for k in (1, 2))
    assert end == ["person2_back", 0] and second["destination"] == ["person1_back", 0] and first["destination"] == ["place", 0]
    assert g["person2_part"]["inputs"]["image"] == ["person1_back", 0], "the second one is painted into the picture with the first"
    size = g["person1_size"]["inputs"]
    assert size["width"] % 32 == size["height"] % 32 == 0 and size["width"] * size["height"] == pytest.approx(1.1e6, rel=.05)
    text = g["person1_text"]["inputs"]
    assert text["prompt"] == ["person1_text_words", 0] and text["images.image_2"] == L("look1.png") and text["images.image_3"] == ["person1_image3", 0]
    assert g["person1_text_words"]["inputs"] == {"string": ADD, "find": "{pose}", "replace": ["person1_pose", 0]} and g["person1_stands"]["inputs"]["image"] == L("body1.png")
    assert "person2_pose" not in g and g["person2_text"]["inputs"]["prompt"] == "Only the face."
    assert [g[f"person{k}_sample"]["inputs"]["seed"] for k in (1, 2)] == [7, 7]
    assert [sum(n["class_type"] == kind for n in g.values()) for kind in ("UNETLoader", "CLIPLoader", "VAELoader", "QwenImage21Cache", "KSampler")] == [1, 1, 1, 1, 2]
    links = {v[0] for n in g.values() for v in n["inputs"].values() if isinstance(v, list) and not isinstance(v, pl.Outside)}
    assert links <= set(g)
    assert not any(g["person2_soft"]["inputs"][side] for side in ("left", "top", "right", "bottom")), "the edge of the picture is not soft"
    assert [g["person1_soft"]["inputs"][side] for side in ("left", "top", "right", "bottom")] == [50, 25, 50, 25]


def test_a_place_with_nothing_to_add_is_the_picture(pl, have):
    g, end = pl.build("qwen", "", 1920, 1088, 7, place=L("place.png"), have=have)
    assert end == ["place", 0] and [n["class_type"] for n in g.values()] == ["ImageScale"]


def test_the_look_on_a_face_has_a_strength(pl, have):
    crowd = lambda **more: json.dumps([{"at": [0, 0, 900, 900], "words": "Add, angry. {pose}", "without": "Add. {pose}", **more}])
    build = lambda text: pl.build("qwen", "", 1920, 1088, 7, place=L("p"), people=text, people_images=drawn(), have=have)[0]
    g = build(crowd(strength=3))
    sample = g["person1_sample"]["inputs"]
    assert sample["cfg"] == 3 and sample["positive"] == ["person1_text", 0] and sample["negative"] == ["person1_plain", 0]
    begin = g["person1_begin"]["inputs"]
    assert begin["cfg"] == 1 and begin["end_at_step"] == sample["start_at_step"] > 0 and sample["latent_image"] == ["person1_begin", 0], "the pose is decided first"
    assert (begin["add_noise"], sample["add_noise"]) == ("enable", "disable")
    assert [g[f"person1_{name}_words"]["inputs"]["string"] for name in ("text", "plain")] == ["Add, angry. {pose}", "Add. {pose}"]
    assert g["person1_plain"]["inputs"] == {**g["person1_text"]["inputs"], "prompt": ["person1_plain_words", 0]}
    for same in (crowd(), crowd(strength=1)):
        assert "person1_plain" not in build(same) and build(same)["person1_sample"]["inputs"]["cfg"] == 1
    with pytest.raises(ValueError, match="0 to 10"):
        build(crowd(strength=11))


def test_people_come_after_the_things(pl, have):
    g, _ = pl.build("qwen", "Make the lamp", 1920, 1088, 7, place=L("cast.png"), spots=L("spots.png"), people=CROWD, people_images=drawn(), have=have)
    assert g["person1_part"]["inputs"]["image"] == ["decode", 0] and g["text"]["inputs"]["prompt"] == "Make the lamp"
    fine = json.dumps([{"name": pl.MODELS["picture_fine"], "on": True, "strength": 1}])
    alone = pl.build("qwen", "", 1920, 1088, 7, place=L("p"), people=CROWD, people_images=drawn(), loras=fine, have=have)[0]
    assert alone["person1_sample"]["inputs"]["steps"] == 25 and "LoraLoaderModelOnly" not in {n["class_type"] for n in alone.values()}


def test_things_in_front_of_people_come_last(pl, have):
    build = lambda **more: pl.build("qwen", "", 1920, 1088, 7, place=L("p"), people=CROWD, people_images=drawn(), front=L("front.png"), have=have, **more)
    g, end = build(front_spots=L("white.png"), front_words="Make the lamp")
    laid, text = g["front_laid"]["inputs"], g["front_text"]["inputs"]
    assert end == ["front_decode", 0] and laid["destination"] == ["person2_back", 0] and laid["source"] == L("front.png")
    assert text["prompt"] == "Make the lamp" and text["images.image_1"] == ["front_laid", 0]
    assert g["front_sample"]["inputs"]["denoise"] < 1 and g["front_new"]["inputs"]["image"] == L("white.png")
    assert [sum(n["class_type"] == kind for n in g.values()) for kind in ("UNETLoader", "CLIPLoader", "VAELoader")] == [1, 1, 1]
    links = {v[0] for n in g.values() for v in n["inputs"].values() if isinstance(v, list) and not isinstance(v, pl.Outside)}
    assert links <= set(g)
    with pytest.raises(ValueError, match="front_words"):
        build(front_spots=L("white.png"))


@pytest.mark.parametrize("knobs, why", [
    ({"without": "lines2"}, "lines2"), ({"without": "body1"}, "body1"), ({"people": "[1]"}, "could not be read"),
    ({"people": json.dumps([{"at": [0, 0, 0, 5], "words": ""}])}, "part of the picture"), ({"people": json.dumps([{"at": [0, 0, 9, 9], "words": ""}] * 9)}, "at most 8"),
    ({"place": None}, "place"), ({"model": "klein"}, "Qwen")])
def test_what_people_need(pl, have, knobs, why):
    knobs = dict(knobs)
    pictures = drawn(knobs.pop("without", None))
    with pytest.raises(ValueError, match=why):
        pl.build(**{"model": "qwen", "width": 1920, "height": 1088, "place": L("p"), "people": CROWD, "people_images": pictures, "have": have, **knobs})
