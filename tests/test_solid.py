import base64
import io
import json
from types import SimpleNamespace

import numpy as np
import pytest
from PIL import Image

import made

CELL = 480
FAR = 6
LENS = 1500
CHAIR = [((-.4, .4), (0, .45), (-.3, .3)), ((-.4, .4), (.45, 1), (-.3, -.15))]  # a seat and its back: .8 wide, 1 high, .6 deep
VIEWS = [(0, 0), (90, 0), (180, 0), (0, 0), (40, 25), (-40, 25)]


@pytest.fixture(scope="module")
def solid(pack):
    return pack.solid


def seen(solid, view, x, y, boxes):
    """What the camera of a view has at these spots of its cell: the points (x right, y down, z away) and whether the chair is there."""
    turn = solid.turned(*view)
    rays = np.stack([(x - CELL / 2) / LENS, -(y - CELL / 2) / LENS, -np.ones_like(x)], -1)
    ways, eye = rays @ turn.T, turn[:, 2] * FAR + (0, .5, 0)
    near = np.full(x.shape, np.inf)
    for box in boxes:
        low, high = np.array(box).T
        with np.errstate(divide="ignore", invalid="ignore"):
            a, b = (low - eye) / ways, (high - eye) / ways
        start, end = np.minimum(a, b).max(-1), np.maximum(a, b).min(-1)
        near = np.where((start < end) & (start < near), start, near)
    own = np.isfinite(near)
    return rays * (1, -1, -1) * np.where(own, near, FAR + 3)[..., None], own


def sheet(solid, boxes, last=None):
    """A prop sheet and what a depth model that makes no mistakes sees on its pages. last: what its last view shows, if that is something else."""
    things = [boxes] * 5 + [last or boxes]
    y, x = np.mgrid[:CELL, :CELL] + .5
    cells = [np.where(seen(solid, v, x, y, thing)[1][..., None], (150, 90, 40), (238, 238, 238)).astype(np.uint8) for v, thing in zip(VIEWS, things)]
    picture = Image.fromarray(np.concatenate([np.concatenate(cells[:3], 1), np.concatenate(cells[3:], 1)]))
    points = []
    for i, (box, _) in enumerate(solid.views(picture)):
        left, top, size = solid.page_of(box)
        py, px = (np.mgrid[:solid.PAGE, :solid.PAGE] + .5) * size / solid.PAGE
        points.append(seen(solid, VIEWS[i], px + left - i % 3 * CELL, py + top - i // 3 * CELL, things[i])[0])
    return picture, points


@pytest.fixture(scope="module")
def chair(solid):
    return sheet(solid, CHAIR)


def test_the_shape_of_a_chair_comes_from_the_views_of_its_sheet(solid, chair):
    facts, shape, look = solid.made(*chair)
    assert "weak" not in facts
    assert facts["wide"] == pytest.approx(.8, abs=.04) and facts["deep"] == pytest.approx(.6, abs=.04)
    right, left = facts["sides"][:2]
    for side, (yaw, pitch) in ((right, VIEWS[4]), (left, VIEWS[5])):
        assert np.dot(side["eye"], solid.turned(yaw, pitch)[:, 2]) > np.cos(np.radians(8))
    assert [s["eye"][0] > .9 for s in facts["sides"] if s["straight" if "straight" in s else "row"] is True] == [False, True, False, False]
    a = np.asarray(Image.open(io.BytesIO(shape))).astype(int)
    assert a.shape == (solid.CELLS * 5, solid.CELLS * 3, 3)
    x, y, z = (((a[..., 0] * 256 + a[..., 1] - 32768) / 1000)[:solid.CELLS, k * solid.CELLS:(k + 1) * solid.CELLS] for k in range(3))
    skin = Image.open(io.BytesIO(look))
    inside = np.asarray(skin.resize((solid.CELLS, solid.CELLS * 5)))[:solid.CELLS, :, 3] > 250
    for v, (low, high) in ((x, (-.4, .4)), (y, (0, 1)), (z, (-.3, .3))):
        assert np.percentile(v[inside], 1) == pytest.approx(low, abs=.06) and np.percentile(v[inside], 99) == pytest.approx(high, abs=.06)
    assert skin.mode == "RGBA"


def test_a_corner_that_the_sheet_shows_mirrored_is_left_out(solid):
    desk = [((-.7, .7), (.9, 1), (-.3, .3)), ((-.7, -.2), (0, .9), (-.3, .3)), ((.62, .7), (0, .9), (-.3, .3))]  # drawers on one side, a board on the other
    other = [((-b, -a), y, z) for (a, b), y, z in desk]
    whole, odd = (solid.made(*sheet(solid, desk, last))[0] for last in (None, other))
    right, wrong = whole["sides"], odd["sides"]
    assert "weak" not in whole and odd["weak"]
    corners = lambda sides: [s["eye"][0] > 0 for s in sides if "straight" not in s]
    assert corners(right) == [True, False] and corners(wrong) == [True]
    assert [s["row"] for s in wrong] == sorted(s["row"] for s in wrong) and wrong[0]["row"] == 0


def test_the_back_is_the_front_mirrored(solid):
    """A chair that is as wide as it is deep, and a sheet that has the back before the side."""
    front, side, chest = (np.zeros((100, 60), bool) for _ in range(3))
    front[45:], front[:45, 5:20], front[:45, 50:55] = True, True, True
    side[45:], side[:45, 48:] = True, True
    chest[:, 20:40] = True
    views = lambda *owns: [SimpleNamespace(own=own) for own in owns]
    assert solid.back_of(views(front, front[:, ::-1], side)) == solid.SIDE
    assert solid.back_of(views(front, side, front[:, ::-1])) == solid.BACK
    assert solid.back_of(views(front, chest, chest)) is None


def test_a_sheet_is_cut_and_its_node_gives_the_shape(pack, solid, chair):
    picture, points = chair
    assert [page.size for page in solid.cut(picture)] == [(solid.PAGE, solid.PAGE)] * 6
    out = json.loads(pack.AnyStudioSolid().make(made.tensor(np.asarray(picture)[None] / 255), {"points": made.tensor(np.stack(points))})["ui"]["storyboard"][0])
    assert out["wide"] == pytest.approx(.8, abs=.04) and Image.open(io.BytesIO(base64.b64decode(out["shape"]))).size == (solid.CELLS * 3, solid.CELLS * 5)


def test_a_sheet_without_its_six_views_has_no_shape(pack, solid, chair):
    a = np.asarray(chair[0]).copy()
    for right in (3 * CELL, 2 * CELL):
        a[CELL:, right - CELL:right] = 238
        picture = Image.fromarray(a)
        assert len(solid.cut(picture)) == (5 if right == 3 * CELL else 4)
        out = pack.AnyStudioSolid().make(made.tensor(a[None] / 255), {"points": made.tensor(np.zeros((5, 4, 4, 3)))})
        assert json.loads(out["ui"]["storyboard"][0]) == {"weak": True}
    blank = Image.new("RGB", (900, 600), (238, 238, 238))
    assert solid.cut(blank) == [blank]


def test_a_sheet_that_shows_both_corners_from_the_same_side_is_weak(solid, chair):
    picture, points = chair
    a = np.asarray(picture).copy()
    a[CELL:, 2 * CELL:] = a[CELL:, CELL:2 * CELL]
    assert solid.made(Image.fromarray(a), points[:5] + [points[4]])[0]["weak"]


def test_a_sheet_that_cuts_a_view_off_is_weak(solid, chair):
    picture, points = chair
    x0, y0, x1, y1 = solid.views(picture)[5][0]
    assert solid.made(picture.crop((0, 0, x1, picture.height)), points)[0]["weak"]


def test_a_corner_that_leans_does_not_fit(solid):
    """A lamp: its ends say nothing about where its foot is, but the outlines from the front and from the side do."""
    own = np.zeros((96, 96), bool)
    own[:36], own[36:, 36:60] = True, True
    lamp = solid.outline(own)
    up, along = np.meshgrid(np.linspace(0, .999, 60), np.linspace(-1, 1, 41))
    half = np.where(up > .625, .5, .125)
    near = np.concatenate([np.stack([along * half, up, half], -1), np.stack([half, up, along * half], -1)]).reshape(-1, 3)
    apart = lambda lean: solid.short((near + (.5, 0, .5) + (0, 0, lean) * (near[:, 1:2] - .5)).clip(0, .999), 40, lamp, lamp)
    assert apart(0) < .005 and apart(.6) > .02


def test_a_white_side_of_which_only_the_edges_show_is_still_a_view(solid, chair):
    a = np.asarray(chair[0]).copy()
    a[:CELL, 2 * CELL:] = 238
    a[100:380, 2 * CELL + 200:2 * CELL + 280] = 120
    a[103:377, 2 * CELL + 203:2 * CELL + 277] = 238
    boxes = [box for box, _ in solid.views(Image.fromarray(a))]
    assert len(boxes) == 6 and np.allclose(boxes[2], (2 * CELL + 200, 100, 2 * CELL + 280, 380), atol=6)


def test_a_pale_thing_stays_whole_though_its_outline_has_gaps(solid):
    a = np.full((400, 400, 3), 230, np.float32)
    a[100:300, 100:300] = 218
    a[98:100, 98:302] = a[300:302, 98:302] = a[98:302, 98:100] = a[98:302, 300:302] = 120
    a[150:156, 98:100] = 224  # a gap
    ground = solid.ground(a)
    assert ground[:90].all() and not ground[120:280, 120:280].any()


def test_a_white_thing_on_dark_paper_is_found_without_its_shadow(solid):
    some = np.random.default_rng(1)
    a = 80 + some.normal(0, 4, (400, 400, 1)) + np.zeros(3)
    y, x = np.mgrid[:400, :400]
    a -= (30 * np.exp(-((x - 260) ** 2 + (y - 300) ** 2) / 3000))[..., None]
    a[100:300, 100:240] = 235
    a[150:200, 120:220] = 30  # a dark thing in it
    ground = solid.ground(a.astype(np.float32))
    assert not ground[103:297, 103:237].any() and ground[:95].mean() > .99 and ground[305:, 243:].mean() > .99
