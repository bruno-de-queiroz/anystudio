"""A closed room as flat pictures of its sides on one sheet, and the sheet closed to its panorama."""
import json

import numpy as np
import pytest
from PIL import Image

from made import tensor

CAM = {"yaw": 0, "pitch": 2, "dist": 4.6, "lens": 21, "ty": .9}
UP = {**CAM, "pitch": -24}
BOX = {"a": 3, "x": [-300, 220], "z": [0, 560], "h": 260}
COLOURS = {"left": (200, 60, 60), "right": (60, 180, 60), "floor": (120, 90, 50), "ceiling": (230, 225, 200), "far": (60, 90, 200), "near": (180, 60, 190)}


@pytest.fixture(scope="module")
def sides(pack):
    return pack.sides


@pytest.fixture(scope="module")
def taken(pack):
    """What a camera sees of a room whose every side has its own colour."""
    def take(cam):
        w, h = 672, 384
        eye, right, up, ahead = pack.inside.opened(cam)[0], *pack.inside.facing(*pack.inside.opened(cam)[0][3:5])
        s = max(h / 20.25, w / 36) * cam["lens"]
        x, y = np.meshgrid((np.arange(w) + .5 - w / 2) / s, (h / 2 - np.arange(h) - .5) / s)
        way = ahead + x[..., None] * right + y[..., None] * up
        size = (*np.array([*BOX["x"], *BOX["z"], BOX["h"]]) / 100, BOX["a"])
        side = pack.look.sides_hit(size, eye[:3], way)
        return np.array([COLOURS[k] for k in ("left", "right", "floor", "ceiling", "far", "near")], np.float32)[side]
    return take


@pytest.fixture(scope="module")
def photo(taken):
    return taken(CAM)


def middle(sides, sheet, side):
    at, extents, whole = sides._apart(BOX)
    x, y, right, low = sides._places(at, extents, whole, sheet.shape[1], sheet.shape[0])[side]
    return sheet[y:low, x:right]


def test_every_side_has_its_own_shape(sides):
    assert sides.size(BOX, "floor") == (960, 1024) and sides.size(BOX, "left") == (1024, 480)
    for side in COLOURS:
        w, h = sides.extent(BOX, side)
        a, b, c = (sides.points(BOX, side, *np.array(at, float)) for at in ((0, 0), (1, 0), (0, 1)))
        assert np.allclose([np.linalg.norm(b - a), np.linalg.norm(c - a)], [w, h])


def test_what_the_photo_shows_of_a_side_is_that_side_only(sides, photo):
    for side in ("left", "right", "far", "floor", "ceiling"):
        picture, seen = sides.shown(photo, CAM, BOX, side)
        assert seen.mean() > .1 and (np.abs(picture[seen] - COLOURS[side]).max(-1) > 3).mean() < .03, side
    assert not sides.shown(photo, CAM, BOX, "near")[1].any()


def test_a_view_that_was_painted_wider_than_the_room_still_fits(sides, photo):
    _, seen = sides.shown(photo, CAM, BOX, "floor")
    wide = sides.shown(photo, CAM, BOX, "floor", (-330, None, None, None))[1]
    assert wide.sum() != seen.sum() and (sides.shown(photo, CAM, BOX, "floor", (-300, 220, 0, None))[1] == seen).all()


def test_a_leaning_door_becomes_upright(sides):
    h, w = 400, 600
    y, x = np.mgrid[:h, :w]
    flat = np.where(((x - .08 * y > 200) & (x - .08 * y < 380) & (y > 80))[..., None], 90, 220).repeat(3, -1).astype(np.float32)
    now, there = sides.squared(flat, np.ones((h, w), bool))
    edge = lambda row: int(np.flatnonzero(now[row, :, 0] < 150)[0])
    assert abs(edge(130) - edge(350)) <= 4 and there.mean() > .8


def test_the_draft_has_every_side_flat_and_apart(sides, photo):
    out = sides.sheet([(photo, CAM, [None] * 4)], BOX)
    assert out.shape[1] == sides.WIDE and out.shape[0] % 32 == 0 and np.allclose(out[3, 3], sides.PAPER)
    colour = lambda side: np.median(middle(sides, out, side).reshape(-1, 3), 0)
    for side in ("left", "right", "far", "floor", "ceiling"):
        assert np.abs(colour(side) - COLOURS[side]).max() < 45, side
    assert middle(sides, out, "near").std((0, 1)).max() < 30, "no picture shows the near wall: it is bare"


def test_the_photo_leads_and_a_view_that_says_otherwise_adds_nothing(sides):
    h, w = 100, 200
    photo, view = np.full((h, w, 3), 100, np.float32), np.full((h, w, 3), 100, np.float32)
    left, right = np.zeros((h, w), bool), np.zeros((h, w), bool)
    left[:, :90] = right[:, 60:] = True
    view[:, 120:] = 130
    flat, seen = sides._together([(photo, left), (view, right)])
    assert seen.all() and np.allclose(flat[:, :90], 100) and np.allclose(flat[:, 130:], 130)
    view[:, 60:90] = 100, 20, 200
    flat, seen = sides._together([(photo, left), (view, right)])
    assert (seen == left).all(), "it moved what was there"
    small = np.zeros((h, w), bool)
    small[:, :20] = True
    assert (sides._together([(photo, small), (view, right)])[0][:, 100:] == view[:, 100:]).all(), "the photo shows too little of it"


def test_the_beams_of_a_ceiling_go_on_where_no_picture_shows_them(sides):
    h, w = 300, 200
    ceiling, seen = np.full((h, w, 3), 220, np.float32), np.zeros((h, w), bool)
    ceiling[100:115] = 60
    seen[40:, :120] = True
    across = np.broadcast_to(sides._beams(ceiling, seen), (h, w, 3))
    assert np.allclose(across[107, 190], 60) and np.allclose(across[60, 190], 220) and np.allclose(across[10, 10], 220)
    along = np.broadcast_to(sides._beams(ceiling.swapaxes(0, 1), seen.T), (w, h, 3))
    assert np.allclose(along[190, 107], 60)


def test_the_sheet_is_closed_without_its_gaps(sides):
    at, extents, whole = sides._apart(BOX)
    high = round(whole[1] * 1536 / whole[0])
    painted = np.full((high, 1536, 3), sides.PAPER, np.float32)
    for side, (x, y, right, low) in sides._places(at, extents, whole, 1536, high).items():
        painted[y + 2:low - 1, x + 2:right - 3] = COLOURS[side]  # painted a little smaller than its draft
    out = sides.closed(painted, BOX)
    ends, room = sides.laid(BOX)
    for side, (x, y, right, low) in sides._places(ends, extents, room, out.shape[1], out.shape[0]).items():
        assert np.allclose(out[y + 2:low - 2, x + 2:right - 2], COLOURS[side], atol=6), side
    assert np.allclose(out[2, 2], sides.PAPER)


def test_the_two_nodes_open_and_close_a_room(pack, sides, photo, monkeypatch):
    monkeypatch.setattr(pack.paste, "tensor", lambda im: tensor(np.asarray(im, np.float32)[None] / 255))  # the tests run without torch
    known = {"box": BOX, "views": [{"cam": CAM}, {"cam": UP, "walls": [None, None, 0, None]}]}
    picture = tensor(photo[None] / 255)
    sheet, width, height, room = pack.AnyStudioUnwrap().unwrap(picture, room=json.dumps(known), view2=picture)
    assert (width, height) == (sheet.shape[2], sheet.shape[1]) and json.loads(room) == known
    whole, = pack.AnyStudioWrap().wrap(sheet, room)
    deep, wide = sides.laid(BOX)[1][::-1]
    assert whole.shape[2] / whole.shape[1] == pytest.approx(wide / deep, abs=.01)


def test_a_long_room_is_painted_as_flat_prints(pack, call, new_film, monkeypatch):
    id = new_film(files={"backgrounds/room.png": b"x"})
    ask = {"pictures": [{"image": "backgrounds/room.png", "cam": CAM}], "box": {"x": [-330, 277], "z": [-359, 670], "h": 307}, "seed": 7}
    status, g = call(f"/anystudio/room/{id}", ask)
    assert status == 200 and g["cache"]["inputs"]["model"] == ["flat", 0] and g["text"]["inputs"]["prompt"] == pack.graphs.FLAT and "made" not in g
    assert g["whole"]["inputs"]["room"] == ["image1", 3] and not pack.sides.thin(BOX)
    monkeypatch.setattr(pack, "installed", set)
    status, answer = call(f"/anystudio/room/{id}", ask)
    assert status == 400 and pack.graphs.MODELS["picture_flat"] in answer["error"]


def test_the_workflow_of_a_room(pack, call, new_film, tmp_path, photo):
    Image.fromarray(photo.astype(np.uint8)).save(tmp_path / "room.png")
    file = (tmp_path / "room.png").read_bytes()
    id = new_film(files={"backgrounds/room.png": file, "backgrounds/up.png": file})
    pictures = [{"image": "backgrounds/room.png", "cam": CAM}, {"image": "backgrounds/up.png", "cam": UP, "walls": [1, None, 2, None]}]
    status, g = call(f"/anystudio/room/{id}", {"pictures": pictures, "box": BOX, "seed": 7})
    draft = g["image1"]["inputs"]
    assert status == 200 and draft["picture"] == ["picture1", 0] and draft["view2"] == ["picture2", 0]
    assert json.loads(draft["room"]) == {"box": BOX, "views": [{"cam": CAM, "walls": None}, {"cam": UP, "walls": [1, None, 2, None]}]}
    assert g["made"]["inputs"]["images.image1"] == ["image1", 0] and g["made"]["inputs"]["images.image2"] == ["picture1", 0]
    assert g["words"]["inputs"]["find"] == "{made}" and "{made}" in g["words"]["inputs"]["string"] and g["text"]["inputs"]["prompt"] == ["words", 0]
    assert sum(n["class_type"].startswith("KSampler") for n in g.values()) == 1, "it is painted once"
    assert g["whole"]["class_type"] == "AnyStudioWrap" and g["save"]["inputs"]["images"] == ["whole", 0]
    status, g = call(f"/anystudio/room/{id}", {"pictures": pictures, "box": {**BOX, "ball": {"x": 0, "z": 0, "r": 2000}}, "seed": 7})
    assert status == 200 and "{around}" in g["words"]["inputs"]["string"] and g["save"]["inputs"]["images"] == ["whole", 0]
    assert call(f"/anystudio/room/{id}", {"pictures": [{"image": "backgrounds/none.png", "cam": CAM}], "box": BOX, "seed": 7})[0] == 400
