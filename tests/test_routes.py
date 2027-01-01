"""What the app asks ComfyUI for, over HTTP."""
import json
import os

import pytest

import made
from comfy import INPUT, OUTPUT

FRAME = {"frames/a.png": made.png(), "frames/b.png": made.png((9, 9, 90)), "characters/mara/mara.png": made.png((90, 9, 9))}


def test_the_app_is_served_and_nothing_around_it(call):
    assert b"<title>AnyStudio</title>" in call("/anystudio/app/")[1]
    assert call("/anystudio/app/logo.svg")[0] == 200
    for path in ("..%2Fstore.py", "%2e%2e/store.py", "nothing.js", "fonts"):
        assert call("/anystudio/app/" + path)[0] == 404


def test_making_opening_and_saving_a_film(call, new_film):
    id = new_film()
    assert id in [p["id"] for p in call("/anystudio/projects")[1]]
    data = call(f"/anystudio/project/{id}")[1]
    assert call(f"/anystudio/project/{id}", data, "PUT") == (200, {"rev": 2})
    assert call(f"/anystudio/project/{id}", data, "PUT")[0] == 409
    assert call("/anystudio/project/not-there")[0] == 404
    assert call("/anystudio/projects", {"name": " "})[0] == 400
    assert call("/anystudio/projects", {})[0] == 400


def test_uploads(call, new_film):
    id = new_film()
    up = lambda name, data, folder="frames", more="": call(f"/anystudio/upload/{id}?folder={folder}&name={name}{more}", data)
    assert up("My%20shot.PNG", made.png()) == (200, {"file": "frames/my-shot.png"})
    assert up("My%20shot.PNG", made.png()) == (200, {"file": "frames/my-shot-2.png"})
    assert up("fake.png", b"not a picture")[0] == 400
    assert up("empty.png", b"")[0] == 400
    assert up("virus.exe", b"MZ")[0] == 400
    assert up("a.png", made.png(), "..%2F..")[0] == 400
    assert not os.path.exists(os.path.join(INPUT, "storyboard", id, "frames", "fake.png"))
    assert up("view.png", made.png(), "camera", "&once=1") == up("view.png", made.png(), "camera", "&once=1") == (200, {"file": "camera/view.png"})
    assert up("view.png", made.png((0, 0, 0)), "camera", "&once=1") == (200, {"file": "camera/view-2.png"}), "drawn anew it is another picture"


def test_files_of_a_film(call, new_film):
    id = new_film(files={**FRAME, "frames/notes.txt": b"secret"})
    assert call(f"/anystudio/file/{id}/frames/a.png") == (200, FRAME["frames/a.png"])
    for path in ("project.json", "frames/notes.txt", "frames/none.png"):
        assert call(f"/anystudio/file/{id}/{path}")[0] == 404
    assert call(f"/anystudio/file/{id}/..%2F..%2Fx.png")[0] == 400


def test_folders_and_moving(call, new_film):
    id = new_film(files=FRAME)
    assert call(f"/anystudio/folder/{id}", {"folder": "props/lamp"})[0] == 200
    assert call(f"/anystudio/move/{id}", {"file": "characters/mara/mara.png", "folder": "other/old"}) == (200, {"file": "other/old/mara.png"})


def test_installed_models(call, comfy):
    offered = call("/anystudio/models")[1]
    assert [m["id"] for m in offered] == ["qwen", "klein", "pimage", "h3image"]
    assert [[m[k] for k in ("poses", "place", "view")] for m in offered] == [[True] * 3, [False] * 3, [True, True, False], [False] * 3]
    comfy.models = []
    assert call("/anystudio/models")[1] == []


def test_the_loras_of_this_computer_and_of_each_model(call, comfy, pack):
    comfy.models = [*pack.graphs.MODELS.values(), "a.safetensors"]
    status, got = call("/anystudio/loras")
    assert status == 200 and "a.safetensors" in got["files"] and list(got["models"]) == ["qwen", "klein", "pimage", "h3image"]
    assert got["models"]["klein"] == [{"name": pack.graphs.MODELS["klein_fast"], "role": "speed", "strength": 1.0, "there": True}]


def test_a_picture_with_a_grid_of_references(call, new_film):
    id = new_film(files=FRAME)
    ask = {"prompt": "x", "images": ["frames/a.png", {"grid": ["frames/a.png", "frames/b.png"]}], "width": 1344, "height": 768, "seed": 1}
    status, g = call(f"/anystudio/picture/{id}", ask)
    grid = g["image2"]["inputs"]["image"]
    assert status == 200 and g["image1"]["inputs"]["image"] == f"storyboard/{id}/frames/a.png"
    assert os.path.isfile(os.path.join(INPUT, grid)), "the grid is drawn"
    assert call(f"/anystudio/picture/{id}", ask)[1]["image2"]["inputs"]["image"] == grid, "and used again"
    assert call(f"/anystudio/picture/{id}", {**ask, "model": "none"})[0] == 400
    assert call(f"/anystudio/picture/{id}", {**ask, "images": ["frames/none.png"]}) == (400, {"error": "frames/none.png is missing from the project folder"})
    assert call(f"/anystudio/picture/{id}", {**ask, "images": ["../../x.png"]})[0] == 400


def test_every_picture_is_the_one_node_and_a_save(call, new_film, comfy):
    id = new_film(files=FRAME)
    a, b = "frames/a.png", "frames/b.png"
    ask = {"prompt": "x", "images": [a], "width": 1344, "height": 768, "seed": 7}
    g = call(f"/anystudio/picture/{id}", ask)[1]
    assert sorted(n["class_type"] for k, n in g.items() if not k.startswith("kept_")) == ["AnyStudioPicture", "LoadImage", "SaveImage"]
    inside = [n for k, n in comfy.inside(g).items() if k.startswith("picture.")]
    assert all(g[f"kept_{k}"] in inside for k in ("unet", "clip", "vae")), "the same loaders outside, or ComfyUI reads the models again for the next picture"
    assert not any(k.startswith("kept_") for k in call(f"/anystudio/picture/{id}", {**ask, "model": "klein"})[1])
    h3 = call(f"/anystudio/picture/{id}", {**ask, "model": "h3image"})[1]
    assert {k for k in h3 if k.startswith("kept_")} == {"kept_unet", "kept_clip", "kept_vae"} and h3["kept_clip"]["inputs"]["type"] == "minimax"
    assert "made" not in h3
    h3 = call(f"/anystudio/picture/{id}", {**ask, "model": "h3image", "images": [b, a], "surfaces": b})[1]
    assert h3["picture"]["inputs"]["made"] == ["made", 0] and h3["flat"]["inputs"]["image"].endswith(b)
    assert [h3["made"]["inputs"][k] for k in ("clip", "images.image1", "images.image2")] == [["reader", 0], ["flat", 0], ["image2", 0]]
    assert "things" not in h3
    h3 = call(f"/anystudio/picture/{id}", {**ask, "model": "h3image", "images": [b, a], "surfaces": b, "prompt": "{things: There stand:}"})[1]
    assert h3["picture"]["inputs"]["things"] == ["things", 0] and h3["things"]["inputs"]["images.image1"] == ["image1", 0]
    assert "There stand: a green sofa." in json.dumps(comfy.inside(h3))
    asked = lambda words: {k: h3[k]["inputs"]["prompt"].split(" ", 4)[:4] for h3 in [call(f"/anystudio/picture/{id}", {**ask, "model": "h3image", "images": [b, a], "surfaces": b, "prompt": words})[1]] for k in ("made", "things") if k in h3}
    assert asked("{made: ground}") == {"made": ["<image1>", "is", "a", "picture"]} and asked("{made: walls}") == {"made": ["<image1>", "shows", "the", "sides"]}
    assert asked("{made: ground} {things: x}")["things"] == ["A", "view", "of", "an"] and asked("{made: walls} {things: x}")["things"] == ["A", "view", "of", "a"]
    knobs = g["picture"]["inputs"]
    assert knobs["image1"] == ["image1", 0] and (knobs["model"], knobs["seed"], knobs["width"]) == ("qwen", 7, 1344)
    assert g["save"]["inputs"]["images"] == ["picture", 0] and g["save"]["inputs"]["filename_prefix"].endswith("-picture")

    g = call(f"/anystudio/picture/{id}", {**ask, "poses": b, "place": a, "spots": b, "control": .5, "loras": [{"name": "a.safetensors", "on": False}]})[1]
    knobs = g["picture"]["inputs"]
    assert [g[knobs[k][0]]["inputs"]["image"] for k in ("poses", "place", "spots")] == [f"storyboard/{id}/{f}" for f in (b, a, b)]
    assert knobs["control"] == .5 and '"on": false' in knobs["loras"]
    assert comfy.inside(g)["picture.control"]["inputs"]["inpaint_image"] == ["picture.place", 0]

    g = call(f"/anystudio/picture/{id}", {**ask, "images": [], "prompt": "", "view": b, "place": a})[1]
    assert g["save"]["inputs"]["filename_prefix"].endswith("-room") and comfy.inside(g)["picture.text"]["inputs"]["images.image_1"] == ["view", 0]

    one = {"look": a, "lines": b, "body": b, "at": [600, 200, 300, 560], "words": "Add the person. {pose}"}
    g = call(f"/anystudio/picture/{id}", {**ask, "images": [], "prompt": "", "place": a, "people": [one, {**one, "body": None, "words": "Add"}]})[1]
    knobs = g["picture"]["inputs"]
    assert json.loads(knobs["people"]) == [{"at": one["at"], "words": one["words"]}, {"at": one["at"], "words": "Add"}]
    assert g["body1"]["inputs"]["image"] == f"storyboard/{id}/{b}" and "look2" in knobs and "body2" not in knobs

    for bad, message in (({"people": [{**one, "at": [1, 2]}]}, "each with a part"), ({"loras": "{"}, "not JSON"), ({"layout": "round"}, "not known"),
                         ({"lifelike": "very"}, "not known"), ({"images": [a] * 17}, "at most 16"), ({"place": "frames/none.png"}, "missing")):
        status, answer = call(f"/anystudio/picture/{id}", {**ask, **bad})
        assert status == 400 and message in answer["error"], bad


def test_a_sharp_photo_of_a_place(call, new_film):
    id = new_film(files=FRAME)
    g = call(f"/anystudio/sharp/{id}", {"image": "frames/a.png", "things": [[.4, .4, .1, .1]], "seed": 3})[1]
    assert g["photo"]["inputs"]["image"] == f"storyboard/{id}/frames/a.png" and g["save"]["inputs"]["filename_prefix"].endswith("-sharp")
    assert call(f"/anystudio/sharp/{id}", {"image": "frames/none.png", "things": [], "seed": 3})[0] == 400


def test_what_is_measured_once(call, new_film):
    id = new_film(files=FRAME)
    g = call(f"/anystudio/body/{id}", {"image": "frames/a.png"})[1]
    assert f"storyboard/{id}/frames/a.png" in [n["inputs"].get("image") for n in g.values()] and "AnyStudioBody" in [n["class_type"] for n in g.values()]
    assert call(f"/anystudio/body/{id}", {"image": "frames/none.png"})[0] == 400
    g = call(f"/anystudio/solid/{id}", {"image": "frames/a.png"})[1]
    assert g["found"]["class_type"] == "AnyStudioSolid" and f"storyboard/{id}/frames/a.png" in [n["inputs"].get("image") for n in g.values()]
    assert call(f"/anystudio/solid/{id}", {"image": "frames/none.png"})[0] == 400
    g = call(f"/anystudio/depth/{id}", {"image": "frames/a.png", "cam": {"yaw": 0, "lens": 20}, "turn": 3})[1]
    assert g["found"]["class_type"] == "AnyStudioDepth"
    assert call(f"/anystudio/depth/{id}", {"image": "frames/none.png", "cam": {"yaw": 0, "lens": 20}})[0] == 400


def test_the_outlines_of_props_need_their_model(call, new_film, comfy, pack):
    id = new_film(files=FRAME)
    ask = {"image": "frames/a.png", "props": [{"name": "desk with lamp", "box": [0, 0, 1, 1]}, {"name": "desk", "box": [0, 0, .5, 1]}]}
    g = call(f"/anystudio/outlines/{id}", ask)[1]
    assert [n["inputs"]["text"].split(":")[0] for n in g.values() if n["class_type"] == "CLIPTextEncode"] == ["desk", "lamp"]
    assert g["found"]["inputs"]["masks2"] == ["seen2", 0] and json.loads(g["found"]["inputs"]["props"]) == ask["props"]
    comfy.models = [m for m in pack.graphs.MODELS.values() if m != pack.graphs.MODELS["outlines"]]
    status, answer = call(f"/anystudio/outlines/{id}", ask)
    assert status == 400 and pack.graphs.MODELS["outlines"] in answer["error"]


def test_the_plan_of_a_room_is_made_once(pack, call, new_film):
    id = new_film(files={**FRAME, "camera/panorama-2.png": made.png((90, 140, 130), (64, 64))})
    ask = {"panorama": "camera/panorama-2.png", "sides": {"far": [0, 0, 1, .5], "floor": [0, .5, 1, 1]}}
    assert call(f"/anystudio/plan/{id}", ask) == (200, {"file": "camera/plan-panorama-2.png"})
    path = os.path.join(INPUT, "storyboard", id, "camera", "plan-panorama-2.png")
    first = os.path.getmtime(path)
    assert call(f"/anystudio/plan/{id}", ask)[0] == 200 and os.path.getmtime(path) == first
    os.utime(path, (first, os.path.getmtime(pack.plan.__file__) - 1))
    assert call(f"/anystudio/plan/{id}", ask)[0] == 200 and os.path.getmtime(path) >= first, "the rule for plans has changed since"
    assert call(f"/anystudio/plan/{id}", {**ask, "panorama": "camera/none.png"})[0] == 400


def test_only_the_words_of_a_picture(call, new_film):
    id = new_film()
    words = lambda **ask: call(f"/anystudio/picture/{id}", {"words": True, **ask})
    assert words(prompt="<image1> waits.", model="klein") == (200, {"words": "<ref_image_0> waits."})
    assert words(view="frames/a.png")[1]["words"].startswith("<image1> is a picture of a place")
    assert words(layout="round")[0] == words(loras="{")[0] == 400


def test_faces_are_only_painted_again_when_the_models_are_there(call, new_film, comfy, pack):
    id = new_film(files=FRAME)
    ask = {"prompt": "x", "images": [], "width": 1344, "height": 768, "seed": 1, "faces": [{"name": "Mara", "what": "woman", "image": "frames/a.png"}]}
    g = call(f"/anystudio/picture/{id}", ask)[1]
    assert g["face1"]["inputs"]["image"] == f"storyboard/{id}/frames/a.png"
    inside = comfy.inside(g)
    assert inside["picture.face1_text"]["inputs"]["images.image_2"] == ["face1", 0] and "- Mara (woman)" in inside["picture.face_ask"]["inputs"]["prompt"]
    assert "picture.face1" not in comfy.inside(call(f"/anystudio/picture/{id}", {**ask, "faces": []})[1])
    comfy.models = [m for m in pack.graphs.MODELS.values() if m != pack.graphs.MODELS["body"]]
    assert "picture.face1" not in comfy.inside(call(f"/anystudio/picture/{id}", ask)[1])


@pytest.mark.parametrize("count, size", [(1, (1413, 864)), (3, (4191, 864)), (4, (2802, 1728))])
def test_the_grid_has_room_for_every_picture(pack, tmp_path, count, size):
    from PIL import Image
    files = []
    for n in range(count):
        files.append(str(tmp_path / f"{n}.png"))
        with open(files[-1], "wb") as f:
            f.write(made.png((250 - n * 60, 20, n * 60)))
    pack.sheet.draw(files, str(tmp_path / "out" / "grid.png"))
    with Image.open(tmp_path / "out" / "grid.png") as im:
        assert im.size == size
        for n in range(count):
            r, c = (n // 2, n % 2) if count == 4 else (0, n)
            assert im.getpixel((24 + c * 1389 + 600, r * 864 + 72 + 300)) == (250 - n * 60, 20, n * 60)


def test_a_clip(call, new_film, comfy):
    id = new_film(files={**FRAME, "clips/p.mp4": b"x", "sounds/a.wav": b"x"})
    ask = {"prompt": "x", "keyframes": [{"image": "frames/a.png", "at": 0}], "refs": ["characters/mara/mara.png"], "sounds": ["sounds/a.wav"], "seconds": 3,
           "width": 672, "height": 384, "seed": 1, "videos": [{"file": "clips/p.mp4", "seconds": 2}], "pins": [{"file": "clips/p.mp4", "at": 1}]}
    status, g = call(f"/anystudio/clip/{id}", ask)
    assert status == 200 and {"key1", "image1", "sound1", "video1", "part1", "clip", "save"} <= set(g)
    assert g["clip"]["inputs"]["part1"] == ["part1", 0] and g["clip"]["inputs"]["key1"] == ["key1", 0], "the node gets the pictures as links"
    assert g["save"]["inputs"]["video"] == ["clip", 0] and g["save"]["class_type"] == "SaveVideo"
    assert call(f"/anystudio/clip/{id}", {**ask, "sounds": ["sounds/none.wav"]})[0] == 400
    ask["faces"] = [{"name": "Mara", "what": "woman", "image": "characters/mara/mara.png"}]
    assert "face1" not in call(f"/anystudio/clip/{id}", ask)[1], "the clips laid in have their faces already"
    g = call(f"/anystudio/clip/{id}", {**ask, "pins": []})[1]
    assert "face1" in g and g["clip"]["inputs"]["faces"] == '[{"name": "Mara", "what": "woman", "face": 1}]'


def test_a_clip_takes_its_loras_and_its_quality(call, new_film, pack):
    id = new_film(files=FRAME)
    ask = {"prompt": "x", "keyframes": [{"image": "frames/a.png", "at": 0}], "refs": [], "sounds": [], "seconds": 3, "width": 672, "height": 384, "seed": 1, "fast": True}
    speed = pack.graphs.MODELS["h3_refs_fast"]
    status, g = call(f"/anystudio/clip/{id}", {**ask, "loras": [{"name": speed, "on": False}]})
    assert status == 200 and g["clip"]["inputs"]["quality"] == "draft"
    assert json.loads(g["clip"]["inputs"]["loras"]) == [{"name": speed, "on": False}]
    assert call(f"/anystudio/clip/{id}", {**ask, "fast": False})[1]["clip"]["inputs"]["quality"] == "final"
    assert call(f"/anystudio/clip/{id}", {**ask, "loras": "{"})[0] == 400


def test_reading_a_picture(call, new_film):
    id = new_film(files=FRAME)
    g = call(f"/anystudio/extract/{id}", {"image": "frames/a.png", "known": [{"name": "Mara", "type": "person", "image": "characters/mara/mara.png"}]})[1]
    assert '"Mara" (person)' in g["ask"]["inputs"]["prompt"] and g["known2"]["inputs"]["image"].endswith("mara.png")
    assert "man" not in g["found"]["inputs"]
    empty = call(f"/anystudio/extract/{id}", {"image": "frames/a.png", "known": [], "empty": True})[1]
    assert {k for k, n in empty.items() if "_meta" in n} >= {"space", "ask", "known"} and "_meta" not in empty["frame"], "the app counts these parts in its progress bar"
    assert empty["found"]["inputs"]["man"] == ["man_pose", 0]
    props = call(f"/anystudio/extract/{id}", {"image": "frames/a.png", "known": [], "names": True, "props": True})[1]
    worn = call(f"/anystudio/extract/{id}", {"image": "frames/a.png", "known": [], "names": True, "props": "worn"})[1]
    assert "wears or carries" in worn["ask"]["inputs"]["prompt"]
    assert "furniture" in props["ask"]["inputs"]["prompt"] and '"person"' not in props["ask"]["inputs"]["prompt"] and "pose" not in props


def test_taking_a_result_into_the_film(call, new_film, comfy):
    id = new_film(files=FRAME)
    graph = call(f"/anystudio/picture/{id}", {"prompt": "x", "images": [], "width": 64, "height": 64, "seed": 1})[1]
    job = call("/prompt", {"prompt": graph})[1]["prompt_id"]
    take = lambda job: call(f"/anystudio/collect/{id}", {"prompt": job, "folder": "frames", "name": "frame-1"})
    assert take(job) == (200, {"file": "frames/frame-1.png"}) and take(job) == (200, {"file": "frames/frame-1-2.png"})
    assert take("unknown")[0] == 404
    out = lambda *items: {"outputs": {"save": {"images": list(items)}}}
    comfy.history["outside"] = out({"type": "output", "subfolder": "../input", "filename": f"storyboard/{id}/project.json"}, {"type": "temp", "filename": "x.png"})
    assert take("outside")[0] == 404


def test_clips_and_deleting_them(call, new_film):
    id = new_film(files={"clips/clip-1.mp4": b"12345", "frames/a.png": b"x"})
    assert call(f"/anystudio/clips/{id}")[1] == [{"file": "clips/clip-1.mp4", "size": 5}]
    assert call(f"/anystudio/clips/{id}/delete", {"files": ["clips/clip-1.mp4", "frames/a.png"]})[0] == 200
    assert call(f"/anystudio/clips/{id}")[1] == [] and call(f"/anystudio/file/{id}/frames/a.png")[0] == 200


def test_deleting_the_files_of_an_asset(call, new_film):
    id = new_film(files={"props/lamp.png": b"x"})
    assert call(f"/anystudio/files/{id}/delete", {"files": ["project.json"]})[0] == 400
    assert call(f"/anystudio/files/{id}/delete", {"files": ["props/lamp.png"]})[0] == 200
    assert call(f"/anystudio/file/{id}/props/lamp.png")[0] == 404


def test_the_film_and_the_node_that_gives_it(call, new_film, pack, tmp_path):
    with open(made.clip(tmp_path / "a.mp4", 1), "rb") as f:
        id = new_film(files={"clips/a.mp4": f.read()})
    node = pack.AnyStudio()
    with pytest.raises(ValueError, match="no rendered version"):
        node.newest(id)
    ask = {"clips": [{"file": "clips/a.mp4", "seconds": 1, "next": {"k": "dissolve", "len": .5}}, {"file": "clips/a.mp4", "seconds": 1, "speed": [2, 2]}], "width": 96, "height": 56}
    status, film = call(f"/anystudio/film/{id}", ask)
    assert status == 200 and film["seconds"] == pytest.approx(1.25, abs=.05)
    full = os.path.join(OUTPUT, "storyboard", id, film["filename"])
    open(os.path.join(OUTPUT, "storyboard", id, "20260101-000000-clip_00001_.mp4"), "wb").close()
    assert node.newest(id)["result"] == (("video", full),), "clips are not taken for films"
    assert film["filename"] in node.IS_CHANGED(id) and node.IS_CHANGED("none") == ""
    assert "project" in node.INPUT_TYPES()["required"]
    for clips in ([], [{"file": "clips/none.mp4", "seconds": 1}]):
        assert call(f"/anystudio/film/{id}", {**ask, "clips": clips})[0] == 400
    with pytest.raises(ValueError, match="choose a film"):
        node.newest("")


def test_deleting_a_film(call, new_film):
    id, other = new_film(files=FRAME), new_film(files=FRAME, name="Other film")
    os.makedirs(os.path.join(OUTPUT, "storyboard", id))
    assert call(f"/anystudio/project/{id}/contents")[1]["assets"] == 3
    assert call(f"/anystudio/project/{id}", method="DELETE") == (200, {})
    assert not os.path.exists(os.path.join(INPUT, "storyboard", id)) and not os.path.exists(os.path.join(OUTPUT, "storyboard", id))
    assert call(f"/anystudio/project/{id}", method="DELETE")[0] == call(f"/anystudio/project/{id}/contents")[0] == 404
    assert call(f"/anystudio/project/{other}")[0] == 200
