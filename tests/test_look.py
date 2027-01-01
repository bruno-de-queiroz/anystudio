"""From what the models saw in a picture to names, figures, a camera and a plain 3D room. The room here is made up, so the right answers are known."""
import base64
import io
import json

import numpy as np
from PIL import Image
import pytest

import made


@pytest.fixture(scope="module")
def look(pack):
    return pack.look


def test_a_small_room_is_not_made_larger(look):
    v, u = np.meshgrid(np.linspace(0, 1, 30), np.linspace(0, 1, 30), indexing="ij")
    wall = lambda f: np.stack(np.broadcast_arrays(*f), -1).astype(float)
    sides = [wall((3 * u - 1.5, 2.4 * v, -.2)), wall((3 * u - 1.5, 0 * u, 3 * v - .2)), wall((3 * u - 1.5, 2.4 + 0 * u, 2.8 - 3 * v))]
    points = np.concatenate([np.concatenate([s, np.full((1, 30, 3), np.nan)]) for s in sides])
    box = look.closed(points, np.full(points[:-1, :-1].shape, 90.), np.array([0, 1.2, 2.]))
    assert box["h"] == 240 and abs(box["z"][0] + 20) < 12, box


def test_a_wall_is_where_it_is_and_not_where_its_window_is(look):
    v, u = np.meshgrid(np.linspace(0, 1, 60), np.linspace(0, 1, 60), indexing="ij")
    window = (abs(u - .5) < .15) & (abs(v - .5) < .25)
    back = np.stack([4 * u - 2, 2.6 * v, np.where(window, -1.25, -1.)], -1)
    floor = np.stack([4 * u - 2, 0 * u, 4 * v - 1], -1)
    points = np.concatenate([back, np.full((1, 60, 3), np.nan), floor])
    box = look.closed(points, np.full(points[:-1, :-1].shape, 90.), np.array([0, 1.2, 2.]))
    assert abs(box["z"][0] + 100) < 4, box


def test_a_floor_that_was_seen_a_degree_off_is_level(look):
    points, normal, _ = made.room()
    s, c = np.sin(np.radians(1.2)), np.cos(np.radians(1.2))
    up = look.level(points, normal, np.array([0, c, s]))
    assert up @ [0, 1, 0] > np.cos(np.radians(.1))
    assert look.level(points, normal, np.array([0, 0, 1.])) @ [0, 0, 1] == 1, "without a floor nothing changes"


def test_the_sides_of_a_box_are_where_the_picture_shows_them(look):
    points = made.room(crate=False)[0]
    place = np.eye(3), np.array([0, -1.2, -3.])
    eye, way = np.array([0, 1.2, 3.]), points * look.FLIP
    shows = lambda box: look.sides_hit([*(v / 100 for v in (*box["x"], *box["z"], box["h"])), box["a"]], eye, way)
    true = shows({"a": 0, "x": [-250, 250], "z": [-100, 500], "h": 280})
    off = {"a": 1.4, "x": [-231, 268], "z": [-113, 500], "h": 263}
    box = look.fitted(off, points, place)
    assert (shows(off) != true).mean() > .05 and (shows(box) != true).mean() < .02, box
    assert box["z"][1] == 500, "nobody sees the wall behind the camera"
    assert look.fitted(off, np.full_like(points, np.nan), place) == {}


def item(kind="person", name="Mara", box=(100, 100, 300, 900), **more):
    return {"type": kind, "name": name, "look": "", "box": list(box), **more}


def test_the_question_names_what_is_known(look):
    assert "already have names" not in look.question([])
    text = look.question([("Mara", "person"), ("Old room", "place")])
    assert 'image 2 is "Mara" (person); image 3 is "Old room" (place)' in text


def test_the_question_names_who_is_in_the_picture(look):
    assert "Mara (woman), Ivo (small boy). Use exactly these names" in look.question([], [("Mara", "woman"), ("Ivo", "small boy")])


def test_one_body_is_not_given_to_two_people(look):
    body = np.array([[500 + 10 * (i % 3), 100 + 40 * i] for i in range(14)], float)
    girl = body * [1, .4] + [0, 500]
    boxes = [[.47, .15, .1, .8], [.47, .6, .1, .3]]
    assert look.twins([body, girl], boxes, 1000, 700) == set()
    assert look.twins([body, body + 3], boxes, 1000, 700) == {1} and look.twins([body, body + 3], boxes[::-1], 1000, 700) == {0}


@pytest.mark.parametrize("text, names", [
    ("Sure! ```json\n" + json.dumps([item()]) + "\n```", ["Mara"]),
    (json.dumps([item(), item(name="Ivo", box=(500, 0, 900, 900))])[:-30], ["Mara"]),  # cut off in the middle
    ("[" + json.dumps(item()) + ", {broken}, " + json.dumps(item("object", "Lamp", (0, 0, 90, 90))) + "]", ["Mara", "Lamp"]),
    ("I can't see anything.", []), ("", []), ("[1, null, \"x\"]", []),
])
def test_untidy_answers(look, text, names):
    assert [i["n"] for i in look.read(text)] == names


def test_what_is_left_out(look):
    seen = look.read(json.dumps([
        item(), item(name="Mara again", box=(105, 100, 300, 900)), item(name="Dot", box=(0, 0, 5, 5)), item(name="No box", box=()),
        item("object", "Broken window"), item("object", "Lamp", (-50, 0, 2000, 500)), item("place", "Room", ()), item("place", "Second place"), item("ghost")]))
    assert [(i["t"], i["n"]) for i in seen] == [("Character", "Mara"), ("Prop", "Lamp"), ("Background", "Room")]
    assert seen[1]["b"] == [0, 0, 1, .5] and seen[2]["b"] == [0, 0, 1, 1]


def test_big_objects_count_as_furniture_unless_somebody_holds_them(look):
    text = json.dumps([item(box=(0, 0, 300, 1000)), item("object", "Red boards", (600, 300, 900, 900)), item("object", "Big map", (50, 300, 280, 700)),
                       item("window", "window", (400, 100, 600, 400)), item("window", "same window", (405, 100, 600, 400)), item("door", "slit", (0, 0, 10, 900))])
    assert [(k, n) for k, _, n in look.fixed(text)] == [("window", "window"), ("furniture", "Red boards")]


def test_boxes_for_the_pose_model(look):
    items = look.read(json.dumps([item(), item("place", "Room")]))
    assert look.boxes(items, 1000, 500) == [{"x": 100, "y": 50, "width": 200, "height": 400}]


def test_which_way_is_up(look):
    _, normal, _ = made.room()
    assert look.floor_up(normal) @ [0, 1, 0] > .999
    assert look.floor_up(np.zeros_like(normal) + [0, 0, -1]) is None, "no floor in the picture"


@pytest.mark.parametrize("turned, yaw", [(0, 0), (90, 270), (180, 180)])
def test_the_camera_is_where_the_picture_was_taken_from(look, turned, yaw):
    cam, figures, place = look.camera([made.person(turned=turned)], [0, 1, 0], made.FOV)
    assert min(abs(cam["yaw"] - yaw), 360 - abs(cam["yaw"] - yaw)) < 1 or min(abs(cam["yaw"] - (360 - yaw)), 1) < 1
    assert abs(cam["dist"] * np.cos(np.radians(cam["pitch"])) - 3) < .1
    figure = np.array(figures[0])
    assert abs(figure[[10, 13], 1].mean() - .06) < .03, "the feet are on the floor"
    assert abs(figure[5, 0] - figure[2, 0] - .36) < .02, "and the person looks to the front of the set"


def test_the_camera_without_people(look):
    points, _, _ = made.room(crate=False)
    cam, figures, place = look.camera([], [0, 1, 0], made.FOV, 16 / 9, points)
    assert figures == [] and place and cam["yaw"] == 0 and 3 < cam["dist"] < 5
    assert look.camera([], None, made.FOV) == ({"lens": 25.7}, [], None)
    assert look.camera([], None, made.FOV, points=np.full_like(points, np.nan))[2] is None


@pytest.mark.parametrize("water, table", [(5, 0), (0, .7), (5, .7)])
def test_the_floor_is_what_people_stand_on(look, water, table):
    """The camera is 1.6 m above a pier: the water beside it is lower, a table in front of it is higher."""
    down, right = np.meshgrid(np.linspace(-.6, .6, 90), np.linspace(-1, 1, 160), indexing="ij")
    high = np.full(down.shape, 1.6)
    high[:, 100:] += water
    high[70:, 20:60] -= table
    z = np.where(down > .02, high / np.maximum(down, .02), 40)
    points = np.stack([right * z, down * z, z], -1)
    assert abs(look.floor_height(points, np.array([0., 1, 0])) + 1.6) < .03
    cam, _, _ = look.camera([], [0, 1, 0], made.FOV, 16 / 9, points)
    assert abs(cam["ty"] + .75 * cam["dist"] * np.sin(np.radians(cam["pitch"])) - 1.6) < .1


def test_the_room_is_scaled_to_the_people(look):
    points, _, _ = made.room(crate=False)
    who = made.person()
    x, y, z = who.T  # put the person into the points, as the room model sees them
    points[(made.HIGH / 2 + y * made.FOCAL / z).astype(int).clip(0, made.HIGH - 1), (made.WIDE / 2 + x * made.FOCAL / z).astype(int)] = who
    assert abs(look.match_scale(points / 2, [who], made.FOCAL) - 2) < .05
    assert look.match_scale(points, [], made.FOCAL) == 1


def seen_at(things):
    """The answer of the vision model for things that stand on the floor of the made-up room: (name, cm, x, z, real height)."""
    v = lambda y, z: 1000 * (.5 + y * made.FOCAL / z / made.HIGH)
    u = lambda x, z: 1000 * (.5 + x * made.FOCAL / z / made.WIDE)
    return json.dumps([{"name": n, "cm": cm, "box": [u(x - .2, z), v(1.2 - high, z), u(x + .2, z), v(1.2, z)]} for n, cm, x, z, high in things])


def test_an_empty_place_gets_the_size_that_most_things_in_it_speak_for(look):
    points, normal, _ = made.room(crate=False)
    up, man = look.floor_up(normal), made.person()
    known = lambda *things: look.known_things(seen_at(things), up, made.FOCAL, made.WIDE, made.HIGH)
    door, chair, table = ("door", 205, 1, 3.5, 2.05), ("chair", 90, -1, 3.8, .9), ("table", 75, 0, 3.5, .75)
    right = look.place_scale(points, up, man, known(door, chair, table))
    assert .9 < right < 1.1
    assert look.place_scale(points / 1.5, up, man, known(door, chair, table)) == pytest.approx(1.5 * right, rel=.05), "the depth was too small"
    wrong = ("bench", 220, -1, 3.5, .6)
    assert look.place_scale(points, up, man * [1, .5, 1], known(door, chair, table, wrong)) == pytest.approx(right, rel=.1), "one that is far off does not matter"
    assert look.place_scale(points, up, None, []) == 1


def test_things_that_say_nothing_about_the_size_are_left_out(look):
    up = look.floor_up(made.room()[1])
    names = lambda text: [n for n, *_ in look.known_things(text, up, made.FOCAL, made.WIDE, made.HIGH)]
    box = lambda *b, cm=100: json.dumps([{"name": "x", "cm": cm, "box": b}])
    assert names(box(400, 400, 500, 800)) == ["x"]
    assert not names(box(0, 500, 1000, 800)) and not names(box(400, 400, 500, 1000)) and not names(box(400, 100, 500, 300)) and not names(box(400, 400, 500, 800, cm=900))
    assert not names("no JSON") and not names('[{"name": "door"}, 5]')


def test_an_empty_place_is_measured_also_when_no_man_was_found_in_it(pack, look):
    _, space = made.seen(look.JOINTS)
    nobody = {"frames": [[]]}
    place = '[{"type": "place", "name": "Room", "box": [0, 0, 1000, 1000]}]'
    out = json.loads(pack.AnyStudioFound().found(place, nobody, space, man=nobody, known=seen_at([("door", 205, 1, 3.5, 2.05)]))["ui"]["storyboard"][0])
    assert out["geo"]["sizes"][0][0] == "door" and out["cam"]["lens"]


def test_an_open_place_is_level_with_its_horizon(pack, look):
    y, x = np.mgrid[0:180, 0:320]
    rays, tilt = np.stack([(x - 160) / 200, (y - 90) / 200, np.ones_like(x, float)], -1), np.radians(5)
    deep = 1.6 / np.maximum(rays @ [0, np.cos(tilt), np.sin(tilt)], 1e-3)
    points = np.where((deep < 60)[..., None], rays * deep[..., None], np.inf)
    leaning = np.tile([0, -np.cos(.35), -np.sin(.35)], (180, 320, 1))
    space = {"points": made.tensor(points[None]), "normal": made.tensor(leaning[None]), "image": made.tensor(np.full((1, 180, 320, 3), .5)), "intrinsics": made.tensor(np.eye(3)[None] * 200 / 320)}
    out = json.loads(pack.AnyStudioFound().found("[]", {"frames": [[]]}, space, known="[]")["ui"]["storyboard"][0])
    assert out["geo"]["box"]["open"] and np.degrees(np.arctan(.75 * np.tan(np.radians(out["cam"]["pitch"])))) == pytest.approx(5, abs=.3)


def test_a_description_does_not_tell_where_a_thing_is(look):
    said = lambda text: look.read(json.dumps([{"type": "object", "name": "Thing", "look": text, "box": [100, 100, 500, 500]}]))[0]["look"]
    assert said("Black cast-iron stove with pipe, sitting against stone wall.") == "Black cast-iron stove with pipe"
    assert said("Wooden table with two chairs, near right wall.") == "Wooden table with two chairs"
    assert said("Small wooden frame hanging on stone wall") == "Small wooden frame"
    assert said("Black metal stove with a pot on top, pipe going up") == "Black metal stove, pipe going up"
    for text in ("Old man in a blue sweater, white beard", "Brass lamp set with green glass"):
        assert said(text) == text


def test_a_thing_that_is_listed_itself_is_no_part_of_another_one(look):
    one = lambda name, text, x: {"type": "object", "name": name, "look": text, "box": [x, 100, x + 200, 500]}
    table, vase = look.read(json.dumps([one("wooden table", "small table with four legs, dark brown, holds a green vase", 100), one("green vase", "round vase with a wide rim", 400)]))
    stove, _ = look.read(json.dumps([one("black stove", "old metal stove with legs, has pot on top, stands on wooden floor", 100), one("Pot", "iron pot", 400)]))
    assert stove["look"] == "old metal stove with legs"
    assert table["look"] == "small table with four legs, dark brown" and vase["look"] == "round vase with a wide rim"


def test_a_thing_is_told_how_far_away_it_is(look):
    points, normal, _ = made.room(crate=False)
    items = [{"t": "Prop", "b": [.4, .4, .2, .2]}, {"t": "Character", "b": [.4, .4, .2, .2]}]
    eye = look.far(items, points, look.floor_up(normal))
    h, w = points.shape[:2]
    assert abs(items[0]["z"] - points[h // 2, w // 2, 2]) < .3 and "z" not in items[1]
    assert abs(eye + look.floor_height(points, look.floor_up(normal))) < .01 and look.far([], points, None) is None


def test_the_sizes_of_known_things_are_told_where_they_stand(look):
    points, normal, _ = made.room(crate=False)
    up = look.floor_up(normal)
    _, _, place = look.camera([], up, made.FOV, 16 / 9, points)
    (name, x, z, high), (_, x2, z2, _) = look.sizes(look.known_things(seen_at([("door", 205, 1, 3.5, 1.9), ("chair", 90, -1, 3.8, .9)]), up, made.FOCAL, made.WIDE, made.HIGH), up, place)
    assert name == "door" and high == pytest.approx(1.9, abs=.1), "as it is in the place, not as it should be"
    assert x - x2 == pytest.approx(2, abs=.15) and z - z2 == pytest.approx(.3, abs=.15)


@pytest.fixture(scope="module")
def built(look):
    points, normal, image = made.room()
    who = [made.person()]
    _, _, place = look.camera(who, look.floor_up(normal), made.FOV, 16 / 9, points)
    return look.scene(points, image, who, made.FOCAL, place, look.fixed(made.ANSWER))


def test_the_room_has_its_real_size(built):
    box = built["box"]
    assert box["a"] % 90 < 1 or box["a"] % 90 > 89
    assert box["x"][1] - box["x"][0] == pytest.approx(500, abs=30), "5 m wide"
    assert not box["open"] and 270 <= box["h"] <= 300
    assert len(built["p"]) == (built["w"] + 1) * (built["h"] + 1) and len(built["c"]) == built["w"] * built["h"] * 6


def test_the_window_is_on_the_back_wall_and_the_crate_on_the_floor(built):
    window, crate = (next(b for b in built["blocks"] if b[0] == k) for k in ("window", "furniture"))
    assert window[5] == window[6] == built["box"]["z"][0], "flat on the wall behind the person"
    assert window[1] > 0 and window[4] > window[3] > 100
    assert crate[3] == 0 and 60 < crate[4] < 95 and crate[1] > 70 and crate[7] == "crate"


def test_a_room_ends_at_its_wall_though_its_window_shows_the_sea(look, built):
    points, normal, image = made.room()
    who = [made.person()]
    _, _, place = look.camera(who, look.floor_up(normal), made.FOV, 16 / 9, points)
    h, w = points.shape[:2]
    points[int(.2 * h):int(.55 * h), int(.3 * w):int(.7 * w)] *= 9
    box = look.scene(points, image, who, made.FOCAL, place, [("window", [.29, .18, .42, .39], "window")])["box"]
    assert not box["open"] and box["z"][0] == pytest.approx(built["box"]["z"][0], abs=15)


def test_the_person_is_not_part_of_the_room(look, built):
    p = np.array([q for q in built["p"] if q])
    middle = p[(np.abs(p[:, 0]) < 25) & (np.abs(p[:, 2]) < 25)]
    assert not len(middle) or middle[:, 1].max() < 40


def test_an_open_place_gets_no_windows(look):
    points, normal, image = made.room(crate=False)
    who = [made.person()]
    _, _, place = look.camera(who, look.floor_up(normal), made.FOV, 16 / 9, points)
    geo = look.scene(points * [8, 1, 8], image, who, made.FOCAL, place, [("window", [.5, .3, .2, .2], "window")])
    assert geo["box"]["open"] and geo["blocks"] == []


def test_holes_are_filled_from_both_sides(look):
    a = np.array([[[0.] * 3, [9.] * 3, [9.] * 3, [3.] * 3]])
    look.fill(a, np.array([[False, True, True, False]]))
    assert a[0, :, 0].tolist() == [0, 1, 2, 3]


def test_the_node_gives_all_of_it(pack):
    out = json.loads(pack.AnyStudioFound().found(made.ANSWER, *made.seen(pack.look.JOINTS))["ui"]["storyboard"][0])
    assert out["floor"] and out["geo"]["blocks"] and len(out["items"][0]["fig"]) == 14
    assert pack.AnyStudioBoxes().boxes(np.zeros((1, 100, 200, 3)), made.ANSWER)[0] == [[{"x": 84, "y": 33, "width": 32, "height": 67}]]


def test_the_node_with_two_people_starts_with_the_bigger_one(pack):
    answer = json.dumps([item(name="Far", box=(700, 400, 760, 700)), item(name="Near", box=(400, 200, 600, 1000))])
    pose, space = made.seen(pack.look.JOINTS, [made.person(1.2, 3.5), made.person(0, 2.5)])
    items = json.loads(pack.AnyStudioFound().found(answer, pose, space)["ui"]["storyboard"][0])["items"]
    middle = {i["n"]: np.mean(i["fig"], 0) for i in items}
    assert abs(middle["Near"][0]) < .1 < abs(middle["Far"][0])


def test_fixed_parts_inside_the_place_are_found(look):
    text = '[{"type":"place","name":"flat","box":[0,0,1000,1000],"fixed":[{"type":"furniture","name":"sofa","box":[380,730,999,999]}]}]'
    assert look.fixed(text)[0][::2] == ("furniture", "sofa") and [i["n"] for i in look.read(text)] == ["flat"]


def test_the_fine_surface_of_a_place(look):
    points = np.zeros((90, 160, 3))
    ys, xs = np.mgrid[0:90, 0:160]
    points[..., 0], points[..., 1], points[..., 2] = (xs - 80) / 50, (ys - 45) / 50, 3
    points[0, 0] = np.inf
    points[0, 159] = [30, -20, 90]
    png = Image.open(io.BytesIO(base64.b64decode(look.shape(points, (np.eye(3), np.array([0, -1.2, 0]))))))
    a = np.asarray(png).astype(int)
    assert a.shape == (90, 480, 3) and a[0, 0, 2] == 0 and a[45, 80, 2] == 255
    x, y, z = ((a[45, 80 + 160 * k, 0] * 256 + a[45, 80 + 160 * k, 1] - 32768) / 1000 for k in range(3))
    assert (x, y, z) == (0, 1.2, -3), "metres, above the floor"
    assert abs(a[0, 159 + 320, 0] * 256 + a[0, 159 + 320, 1] - 32768) < 25000, "what is far outside a window comes closer"
