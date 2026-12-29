"""A room with any number of walls: its corners are found in its pictures, and its sides laid flat and closed again."""
import json

import numpy as np
import pytest
from PIL import Image

from made import tensor

LOOP = [[0, 0], [600, 0], [600, 300], [340, 300], [340, 650], [0, 650]]
SLANTED = [[0, 0], [400, 0], [600, 200], [600, 500], [0, 500]]
SLANT = [[0, 0], [600, 0], [560, 450], [0, 450]]
SQUARE = [[0, 0], [600, 0], [600, 450], [0, 450]]
CAMS = [{"yaw": -20, "pitch": 4, "dist": 2.5, "lens": 17, "tx": 1.2, "ty": 1.35, "tz": 1.6}, {"yaw": 150, "pitch": 4, "dist": 2.5, "lens": 17, "tx": 2.4, "ty": 1.35, "tz": 2.6},
        {"yaw": 215, "pitch": 4, "dist": 2.5, "lens": 17, "tx": 2.3, "ty": 1.35, "tz": 2.3}]
FRONT, SIDE = (30, 30, 30), (250, 0, 250)
COLOURS = np.array([(200, 60, 60), (60, 180, 60), (60, 90, 200), (180, 60, 190), (200, 180, 60), (60, 180, 190), (120, 90, 50), (230, 225, 200)], np.float32)


@pytest.fixture(scope="module")
def taken(pack):
    """What a camera sees of a room whose every side has its own colour, and what MoGe measures there."""
    def take(loop, cam, high=2.6, w=672, h=384, cabinet=None):
        eye, (right, up, ahead), lens = pack.corners.opened(cam)
        s = max(h / 20.25, w / 36) * lens
        a, b = (np.arange(w) + .5 - w / 2) / s, (h / 2 - np.arange(h) - .5) / s
        x, y = np.meshgrid(a, b)
        way = ahead + x[..., None] * right + y[..., None] * up
        with np.errstate(divide="ignore", invalid="ignore"):
            far = np.where(way[..., 1] < 0, -eye[1], high - eye[1]) / way[..., 1]
            side = np.where(way[..., 1] < 0, 6, 7)
            for k, (p, _, long, into) in enumerate(pack.corners.walls(np.array(loop) / 100)):
                p, into = np.array(p), np.array(into)
                t = ((p - eye[[0, 2]]) @ into) / (way[..., [0, 2]] @ into)
                at = (eye[[0, 2]] + way[..., [0, 2]] * t[..., None] - p) @ np.array([into[1], -into[0]])
                near = (t > 0) & (t < far) & (at >= -1e-6) & (at <= long + 1e-6)
                far, side = np.where(near, t, far), np.where(near, k, side)
        colour = COLOURS[side]
        if cabinet:  # x, y and z of its two corners; it looks towards us
            with np.errstate(divide="ignore", invalid="ignore"):
                ends = np.stack([(np.array(c) - eye) / way for c in zip(*cabinet)])
            into, out = ends.min(0), ends.max(0).min(-1)
            hit = (into.max(-1) < out) & (into.max(-1) > 0) & (into.max(-1) < far)
            colour = np.where(hit[..., None], np.where((into.argmax(-1) == 2)[..., None], FRONT, SIDE), colour).astype(np.float32)
            far = np.where(hit, into.max(-1), far)
        return colour, (np.stack([x, -y, np.ones_like(x)], -1) * far[..., None]).astype(np.float32)
    return take


@pytest.fixture(scope="module")
def find(pack, taken):
    """What the node makes of a room of which it knows the size and the cameras."""
    def run(loop, cams, more={}):
        shots = [taken(loop, cam) for cam in cams]
        inputs = {f"{k}{n}": v for n, (photo, points) in enumerate(shots, 1) for k, v in (("picture", tensor(photo[None] / 255)), ("space", {"points": tensor(points[None])}))}
        wide, deep = np.ptp(loop, 0).tolist()
        known = {"box": {"a": 0, "x": [0, wide], "z": [0, deep], "h": 260, "own": True, "loop": [], **more}, "views": [{"cam": cam, "walls": None} for cam in cams]}
        with pytest.MonkeyPatch.context() as m:
            m.setattr(pack.paste, "tensor", lambda im: tensor(np.asarray(im, np.float32)[None] / 255))  # the tests run without torch
            out = pack.AnyStudioCorners().find(json.dumps(known), **inputs)
            return json.loads(out["ui"]["storyboard"][0]), out["result"], pack.AnyStudioWrap().wrap(out["result"][0], out["result"][3])[0]
    return run


@pytest.fixture(scope="module")
def found(find):
    return find(LOOP, CAMS)


def middle(pack, sheet, side, loop):
    x, y, right, low = pack.anyroom.places(np.array(loop) / 100, 2.6)[0][side]
    there = pack.anyroom.inside(np.array(loop) / 100, side, right - x, low - y)
    return sheet[y:low, x:right][np.asarray(there, bool)]


def off(loop, true):
    return np.linalg.norm(np.array(loop)[:, None] - np.array(true)[None], axis=-1).min(1).max()


def test_the_corners_are_found_from_the_size_alone(pack, found, taken):
    box = found[0]
    assert len(box["loop"]) == 6 and off(box["loop"], LOOP) < 20, box
    assert box["own"] and box["x"][1] - box["x"][0] == 600 and box["z"][1] - box["z"][0] == 650
    cams = [{**CAMS[0], "dist": .01, "tx": x, "tz": 4.4, "yaw": yaw} for x, yaw in ((.6, -40), (5.4, 40))]
    loop, turn, _ = pack.corners.found([pack.corners.seen(*taken(SLANTED, cam), cam) for cam in cams], 6, 5, 2.6)
    assert len(loop) == 5 and off(loop * 100, SLANTED) < 30 and abs(turn) < 1, loop


def test_a_room_that_was_measured_a_little_wrong_is_put_right(pack, taken):
    shots = [taken(LOOP, cam) for cam in CAMS]
    low = {**CAMS[0], "ty": 1.22}
    views = [pack.corners.turned(pack.corners.seen(*shot, cam), -3) for shot, cam in zip(shots, [low, *CAMS[1:]])]
    loop, turn, back = pack.corners.found(views, 6, 6.5, 2.6)
    assert abs(turn - 3) < .6 and off(loop * 100, LOOP) < 20, (turn, loop)
    assert abs(back[0][1]["yaw"] - CAMS[0]["yaw"]) < .6 and abs(back[0][1]["ty"] - 1.35) < .04, "the height of the room says how high its camera stood"


def test_every_side_of_the_draft_is_flat_and_has_its_own_colour(pack, found):
    box, (sheet, *_), _ = found
    sheet, loop = np.asarray(sheet[0]) * 255, box["loop"]
    (width, tall), at = pack.anyroom.places(np.array(loop) / 100, 2.6)[::-1]
    assert sheet.shape == (tall, width, 3) and width % 32 == 0 == tall % 32
    assert np.allclose(sheet[3, 3], pack.sides.PAPER) and set(at) == {0, 1, 2, 3, 4, 5, "floor", "ceiling"}
    start = int(np.argmin(np.linalg.norm(np.array(loop) - LOOP[0], axis=1)))
    for n, side in enumerate([*((start + k) % 6 for k in range(6)), "floor"]):
        colour = np.median(middle(pack, sheet, side, loop), 0)
        assert np.argmin(np.abs(COLOURS / COLOURS.max(1, keepdims=True) - colour / colour.max()).sum(1)) == n, side
    x, y, right, low = at["floor"]
    assert np.allclose(sheet[low - 6, right - 6], pack.sides.PAPER), "the part outside of the room is cut away"


def test_what_stands_at_a_wall_is_only_its_front_on_one_wall(pack, taken):
    loop, cams = np.array(LOOP) / 100, [{**CAMS[0], "yaw": 25, "dist": .01, "tx": 1.6, "tz": 2.6}, {**CAMS[0], "yaw": -20, "dist": .01, "tx": 4.6, "tz": 2.7}]
    views = [pack.corners.seen(*taken(LOOP, cam, cabinet=((4.4, 5.9), (0, .9), (0, .6))), cam) for cam in cams]
    for beside in (0, .15):  # a room that is found a little beside its place gives the same walls
        sheet = pack.anyroom.sheet(views, loop + [beside, 0], 2.6)
        like = lambda side, colour: np.abs(sheet[(at := pack.anyroom.places(loop, 2.6)[0][side])[1]:at[3], at[0]:at[2]] - colour).max(-1) < 60
        front = like(0, FRONT)
        tall, wide = front.shape
        assert front[round(tall * .7):, round(wide * .76):round(wide * .96)].mean() > .97 and front[:round(tall * .6)].mean() < .01 and front[:, :round(wide * .7)].mean() < .01
        assert not any(like(side, SIDE).any() for side in range(6)), "neither its side nor its top is seen"
        assert not like(1, FRONT).any() and not like(5, FRONT).any(), "nothing of it is on the next wall"
        assert like(0, COLOURS[1]).mean() < .005 and like(0, COLOURS[6]).mean() < .005, "nor is anything of the next wall or the floor on this one"


def test_two_that_stand_on_each_other_are_two_fronts(pack):
    piece = np.zeros((60, 40), bool)
    piece[:30] = piece[30:, 10:28] = True
    assert pack.anyroom._stacked(piece) == [(0, 30), (30, 60)] and pack.anyroom._stacked(piece[:30]) == [(0, 30)]


def test_a_ceiling_seen_only_near_the_walls_has_its_own_colour(pack, taken):
    loop, cam = SQUARE, {**CAMS[0], "yaw": 0, "pitch": 5, "dist": .01, "tx": 3, "tz": 3.5}
    sheet = pack.anyroom.sheet([pack.corners.seen(*taken(loop, cam), cam)], np.array(loop) / 100, 2.6)
    colour = np.median(middle(pack, sheet, "ceiling", loop), 0)
    assert np.abs(colour / colour.max() - COLOURS[7] / COLOURS[7].max()).max() < .1


def test_the_painted_sheet_is_closed_without_its_gaps(pack):
    loop = np.array(LOOP) / 100
    at, (width, tall) = pack.anyroom.places(loop, 2.6)
    painted = np.full((tall, width, 3), pack.sides.PAPER, np.float32)
    for n, side in enumerate([*range(6), "floor", "ceiling"]):
        x, y, right, low = at[side]
        there = pack.anyroom.inside(loop, side, right - x, low - y)
        painted[y:low, x:right][there] = COLOURS[n]
    out = pack.anyroom.closed(painted, {"loop": LOOP, "h": 260})
    long = sum(w[2] for w in pack.corners.walls(loop))
    assert out.shape[1] / out.shape[0] == pytest.approx(long / (2 * 6.5 + 2.6), abs=.02)
    row = out[round(out.shape[0] * (6.5 + 1.3) / 15.6)]
    x = 0
    for n in pack.anyroom.order(loop):
        wide = list(pack.corners.walls(loop))[n][2]
        assert np.allclose(row[round((x + wide / 2) / long * len(row))], COLOURS[n], atol=6), n
        x += wide
    first = min(list(pack.corners.walls(loop))[pack.anyroom.order(loop)[0]][2], long - 6)
    spot = lambda u, v: out[round(v / 15.6 * out.shape[0]), round((first + u) / long * out.shape[1])]
    assert np.allclose(spot(1, 6.5 + 2.6 + 5), COLOURS[6], atol=6) and np.allclose(spot(5, 6.5 + 2.6 + 5), pack.sides.PAPER)
    assert np.allclose(spot(1, 1), COLOURS[7], atol=6) and np.allclose(spot(5, 1), pack.sides.PAPER)


def test_a_floor_that_reaches_its_edge_only_with_a_narrow_hallway_is_found_whole(pack):
    loop = np.array([[0, 0], [1, 0], [1, 2], [7.8, 2], [7.8, 5.3], [0, 5.3]])
    at, (width, tall) = pack.anyroom.places(loop, 2.6)
    painted = np.full((tall, width, 3), pack.sides.PAPER, np.float32)
    for side, (x, y, right, low) in at.items():
        painted[y:low, x:right][pack.anyroom.inside(loop, side, right - x, low - y)] = COLOURS[0]
    there = pack.anyroom.found(painted, loop, 2.6)
    assert {side: there[side] for side in ("floor", "ceiling")} == {side: at[side] for side in ("floor", "ceiling")}


def test_a_camera_in_a_turned_room_is_the_same_camera_in_its_box(pack):
    turned = {**CAMS[0], "yaw": CAMS[0]["yaw"] + 90, "tx": CAMS[0]["tz"], "tz": -CAMS[0]["tx"]}
    back = pack.corners.within(turned, {"a": 90})
    assert {k: pytest.approx(v) for k, v in CAMS[0].items()} == back


def test_tiles_and_beams_of_a_ceiling(pack):
    rng = np.random.default_rng(3)
    plain = np.clip(225 + rng.normal(0, 1.5, (800, 900, 1)), 0, 255).repeat(3, -1).astype(np.float32)
    seen = np.ones(plain.shape[:2], bool)
    beams, tiles = plain.copy(), plain.copy()
    for k in range(20, 900, 40):
        beams[k:k + 6] = tiles[k:k + 6] = 90
        tiles[:, k:k + 6] = 90
    assert [pack.anyroom.lined(p, seen) for p in (plain, beams, tiles)] == ["", "beams", "grid"]


def test_the_tiles_of_a_ceiling_go_on_where_no_picture_shows_them(pack):
    ceiling = np.full((900, 1000, 3), 225, np.float32)
    ceiling[np.arange(900) % 60 < 5] = ceiling[:, np.arange(1000) % 60 < 5] = 90
    seen = np.zeros(ceiling.shape[:2], bool)
    seen[100:800, 100:700] = True
    whole = pack.anyroom._tiles(ceiling, seen)
    assert np.abs(whole[400:800, 750:950].mean(-1) - ceiling[400:800, 750:950].mean(-1)).mean() < 25
    assert pack.anyroom._tiles(ceiling[:90, :90], np.ones((90, 90), bool)) is None, "too small to tell"


def test_corners_that_somebody_set_are_not_looked_for(pack, find):
    ell = [[-100, 50], [500, 50], [500, 350], [240, 350], [240, 700], [-100, 700]]
    box, (_, _, _, room, flat), whole = find(LOOP, CAMS, {"loop": ell, "x": [-100, 500], "z": [50, 700]})
    assert box["loop"] == ell and box["x"] == [-100, 500] and box["a"] == 0 and flat is True and json.loads(room) == {"box": box}
    assert find(SQUARE, CAMS[:2], {"loop": SLANT})[0]["loop"] == SLANT, "also when there are four"


def test_a_wall_ends_at_its_own_edge_also_where_something_hangs_over_it(pack, taken):
    cam = {"yaw": 270, "pitch": 4, "dist": 1, "lens": 17, "tx": 1.4, "ty": 1.35, "tz": 4.2}
    photo, points = taken(LOOP, cam, cabinet=((2.9, 3.4), (1.9, 2.6), (2.95, 4)))
    sheet = pack.anyroom.sheet([pack.corners.seen(photo, points, {**cam, "tz": cam["tz"] - .25})], np.array(LOOP) / 100, 2.6)
    wall = middle(pack, sheet, 3, LOOP)
    assert (np.abs(wall - COLOURS[1]).max(-1) < 60).mean() < .01, "nothing of the wall behind it"
    assert (np.abs(wall - COLOURS[3]).max(-1) < 60).mean() > .6


def test_pictures_of_a_wall_that_were_measured_beside_each_other_show_its_things_once(pack, taken):
    loop = np.array(SQUARE) / 100
    cams = [{"yaw": 0, "pitch": 0, "dist": 1, "lens": 17, "tx": x, "ty": 1.3, "tz": 2} for x in (1.8, 4.2)]
    cabinet = ((2.5, 3.5), (.8, 2), (0, .05))
    shots = [taken(SQUARE, cam, cabinet=cabinet) for cam in cams]
    cams[1] = {**cams[1], "tx": cams[1]["tx"] + .24}
    views = [pack.corners.seen(*shot, cam) for shot, cam in zip(shots, cams)]
    surfaces = [pack.anyroom._surface(cam, points, pack.anyroom._depth(cam, points, loop, 2.6)) for _, cam, points in views]
    looks = [(np.array([0, 6, 0, 2.6]), np.zeros(3))] * 2
    ends = [look[0][0] for look in pack.anyroom._together(views, surfaces, looks, loop, 2.6, 0)]
    assert abs(ends[1] - ends[0]) == pytest.approx(.24, abs=.05)


def test_the_earlier_of_two_pictures_that_show_a_wall_as_well_is_believed(pack):
    def cut(colour, first, last, good):
        seen = np.zeros((300, 600), bool)
        seen[:, first:last] = True
        return np.full((300, 600, 3), colour, np.float32), seen, seen * good
    flat, seen = pack.anyroom._joined([cut(200, 0, 500, .9), cut(100, 0, 520, .95)])
    assert (flat[seen] == 200).all()
    flat, seen = pack.anyroom._joined([cut(200, 0, 450, .5), cut(100, 0, 600, .9)])
    assert (flat[seen] == 100).all(), "but not when a later one shows it much better"


def test_the_side_of_a_niche_is_not_on_its_wall_but_that_of_a_shelf_is(pack):
    turned = np.zeros((300, 400), bool)
    turned[80:300, 100:140] = turned[100:160, 300:320] = True
    aside = pack.anyroom._aside(turned)
    assert aside[90:290, 105:135].all() and not aside[:, 200:].any()


def test_what_is_seen_of_a_wall_goes_on_in_its_plain_colours_only(pack):
    flat = np.full((300, 700, 3), 200, np.float32)
    flat[:, 400:] = (90, 30, 20)
    seen = np.zeros((300, 700), bool)
    seen[100:250, 50:150] = seen[100:250, 190:300] = seen[100:250, 420:500] = True
    whole, there = pack.anyroom._filled(flat, seen, np.full_like(flat, 205))
    assert there[:, 60:290].all() and np.allclose(whole[:, 60:290], 200, atol=1)
    assert np.allclose(whole[:90, 440:480], 200, atol=1), "the wall goes on over a door, not the door over the wall"
    assert not there[:, 310:400].any() and not there[:, 600:].any()


def test_the_nodes_open_and_close_a_room(pack, find, found):
    box, (sheet, width, height, room, flat), whole = found
    assert (width, height) == (sheet.shape[2], sheet.shape[1]) and json.loads(room) == {"box": box}
    assert flat is True
    long = sum(w[2] for w in pack.corners.walls(np.array(box["loop"]) / 100))
    assert whole.shape[2] / whole.shape[1] == pytest.approx(long / 15.6, abs=.02)
    box, (sheet, _, _, _, flat), whole = find(SQUARE, [{**CAMS[0], "tx": 2.5, "tz": 2.8}, {**CAMS[1], "tx": 3, "tz": 1.6}])
    assert "loop" not in box and flat is False and sheet.shape[2] == pack.sides.WIDE, "four walls are painted as a box"
    ends = pack.sides.laid(box)[1]
    assert whole.shape[2] / whole.shape[1] == pytest.approx(ends[0] / ends[1], abs=.01)


def test_the_workflow_of_a_room_with_any_number_of_walls(pack, call, new_film, tmp_path, monkeypatch):
    Image.new("RGB", (160, 90)).save(tmp_path / "room.png")
    id = new_film(files={"backgrounds/room.png": (tmp_path / "room.png").read_bytes()})
    pictures = [{"image": "backgrounds/room.png", "cam": cam} for cam in CAMS[:2]]
    box = {"a": 0, "x": [0, 600], "z": [0, 650], "h": 260, "loop": []}
    status, g = call(f"/anystudio/room/{id}", {"pictures": pictures, "box": box, "seed": 7})
    assert status == 200 and json.loads(g["found"]["inputs"]["room"])["box"] == box
    assert g["found"]["inputs"]["picture2"] == ["picture2", 0] and g["found"]["inputs"]["space2"] == ["space2", 0]
    assert g["text"]["inputs"]["prompt"] == ["say", 0] and g["say"]["inputs"] == {"switch": ["found", 4], "on_false": ["words", 0], "on_true": pack.graphs.FLAT}
    assert g["cache"]["inputs"]["model"] == ["model", 0] and g["model"]["inputs"] == {"switch": ["found", 4], "on_false": ["fast", 0], "on_true": ["flat", 0]}
    assert g["text"]["inputs"]["images.image_1"] == ["found", 0]
    assert g["size"]["inputs"]["width"] == ["found", 1] and g["whole"]["inputs"]["room"] == ["found", 3] and g["save"]["inputs"]["images"] == ["whole", 0]
    assert sum(n["class_type"].startswith("KSampler") for n in g.values()) == 1, "it is painted once"
    monkeypatch.setattr(pack, "installed", set)
    status, answer = call(f"/anystudio/room/{id}", {"pictures": pictures, "box": box, "seed": 7})
    assert status == 400 and pack.graphs.MODELS["picture_flat"] in answer["error"], "it says which file is missing"
    assert call(f"/anystudio/room/{id}", {"pictures": pictures, "box": {k: box[k] for k in "axzh"}, "seed": 7})[0] == 200, "a box is painted without it"
