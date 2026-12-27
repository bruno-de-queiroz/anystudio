"""The props of a scenario stand where its photo shows them: a room with blocks in it whose places are known is measured without a mistake, and they are found again."""
import io

import numpy as np
import pytest
from PIL import Image

CAM = {"yaw": 8, "pitch": 6, "dist": 4.2, "lens": 22, "ty": .8}
BOX = {"a": 0, "x": [-250, 250], "z": [-250, 400], "h": 260}
WALLS = np.array([BOX["x"], [0, BOX["h"]], BOX["z"]]).T / 100
LOW, HIGH = np.array([(-.4, 0, -.3), (.4, 1, .3)])  # a block .8 wide and .6 deep, 1 high
GRID = 48
FIRST, SECOND = (-1.1, -.9, 25, 1.1), (.9, -1.2, 340, .8)


def through(eye, ways, low, high):
    """How far a ray goes to a block and out of it again."""
    with np.errstate(divide="ignore", invalid="ignore"):
        a, b = (low - eye) / ways, (high - eye) / ways
    return np.minimum(a, b).max(-1), np.maximum(a, b).min(-1)


def png(a):
    out = io.BytesIO()
    Image.fromarray(np.asarray(a)).save(out, "PNG")
    return out.getvalue()


opened = lambda file: Image.open(io.BytesIO(file))


@pytest.fixture(scope="module")
def block(pack):
    """The shape of the block as solid.py writes it, seen from all around."""
    y, x = (np.mgrid[:GRID, :GRID] + .5) / GRID * 2 - 1
    sides, points, seen = [], [], []
    for row, yaw in enumerate(range(0, 360, 45)):
        turn = pack.solid.turned(yaw, 12)
        eye = np.stack([x, -y, np.full_like(x, 4)], -1) @ turn.T + (0, .5, 0)
        near, far = through(eye, -turn[:, 2] + 1e-9, LOW, HIGH)
        sides.append({"row": row, "eye": turn[:, 2].tolist()})
        points.append(eye - turn[:, 2] * near[..., None])
        seen.append(near < far)
    seen = np.concatenate(seen)
    look = np.dstack([np.full((*seen.shape, 3), 40, np.uint8), seen * np.uint8(255)])
    return {"wide": .8, "deep": .6, "full": 1, "sides": sides}, png(pack.solid.packed(np.concatenate(points), seen)), png(look)


@pytest.fixture(scope="module")
def shown(pack):
    """The surface of a photo of the room with blocks and rugs in it, the photo, and the same without them."""
    def take(blocks=(), rugs=()):
        v = pack.inside.opened(CAM)[0]
        ways, eye = pack.seat.rays(v) + 1e-9, v[:3]
        far = through(eye, ways, *WALLS)[1]
        photo = np.full((*far.shape, 3), 170, np.uint8)
        for x, z, r in rugs:
            at = eye + far[..., None] * ways
            photo[(at[..., 1] < .01) & (np.hypot(at[..., 0] - x, at[..., 2] - z) < r)] = 60, 60, 160
        for x, z, turn, tall in blocks:
            s, c = np.sin(np.radians(turn)), np.cos(np.radians(turn))
            local = lambda p: np.stack([p[..., 0] * c - p[..., 2] * s, p[..., 1], p[..., 0] * s + p[..., 2] * c], -1)
            near, out = through(local(eye - (x, 0, z)), local(ways), LOW * tall, HIGH * tall)
            on = (near < out) & (near < far)
            far, photo[on] = np.where(on, near, far), 40
        points = eye + far[..., None] * ways
        return png(pack.solid.packed(points, np.ones(far.shape, bool))), png(photo), png(np.full_like(photo, 170))
    return take


def spot(pack, place):
    """The box of a block in the photo, 0 to 1."""
    v = pack.inside.opened(CAM)[0]
    corners = np.array([(x, y, z) for x in (LOW[0], HIGH[0]) for y in (0, 1) for z in (LOW[2], HIGH[2])])
    x, y, _ = pack.inside.project(pack.seat.stood(corners, place), v, 1, 9 / 16)
    x, y = np.clip(x, 0, 1), np.clip(y * 16 / 9, 0, 1)
    return [x.min(), y.min(), np.ptp(x), np.ptp(y)]


@pytest.fixture(scope="module")
def places(pack):
    def find(seen, props):
        surface, photo, empty = seen
        read = lambda shape, own, look, *rest: (shape, pack.inside.surface(opened(own)), opened(look).convert("RGBA"), *rest)
        return pack.seat.places(pack.inside.surface(opened(surface)), opened(photo), opened(empty), CAM, BOX, {k: read(*p) for k, p in props.items()})
    return find


def test_each_block_is_found_where_it_stands(pack, block, shown, places):
    guess = {"first": (*block, spot(pack, FIRST), 10, 1.0, 0), "second": (*block, spot(pack, SECOND), 350, .9, 0)}
    found = places(shown([FIRST, SECOND]), guess)
    for id, (x, z, turn, tall) in {"first": FIRST, "second": SECOND}.items():
        at = found[id]
        assert np.hypot(at["x"] - x, at["z"] - z) < .08, id
        assert abs((at["t"] - turn + 180) % 360 - 180) < 8 and at["h"] == pytest.approx(tall, abs=.06), id


def test_what_the_photo_does_not_show_has_no_place(pack, block, shown, places):
    assert places(shown([FIRST]), {"second": (*block, spot(pack, SECOND), 0, .8, 0)}) == {}


def test_a_block_does_not_go_through_a_wall(pack, block):
    assert pack.seat.through(block[0], (0, 0, 0, 1), BOX) == 0
    assert pack.seat.through(block[0], (2.3, 0, 0, 1), BOX) == pytest.approx(.2)


def rug(pack):
    y, x = np.mgrid[:600, :600] + .5
    own = np.hypot(x - 300, y - 300) < 200
    a = np.where(own[..., None], (60, 60, 160), (238, 238, 238)).astype(np.uint8)
    return pack.solid.made(Image.fromarray(a), [])


def test_a_rug_is_one_view_from_above(pack):
    shape, own, look = rug(pack)
    assert (shape["wide"], shape["deep"], shape["flat"]) == (pytest.approx(1, abs=.02), 1, True) and shape["full"] == pytest.approx(np.pi / 4, abs=.03)
    points, there = pack.inside.surface(opened(own))
    assert there.all() and np.allclose(points[..., 1], 0) and points[0, 0] == pytest.approx([-.5, 0, -.5], abs=.02)
    look = np.asarray(opened(look))
    assert look[look.shape[0] // 2, look.shape[1] // 2, 3] == 255 and look[2, 2, 3] == 0


def test_a_rug_is_found_on_the_floor(pack, shown, places):
    x, z, r = -.3, -.2, .8
    v = pack.inside.opened(CAM)[0]
    ring = np.array([(x + r * np.cos(a), 0, z + r * np.sin(a)) for a in np.linspace(0, 7, 60)])
    u, w, _ = pack.inside.project(ring, v, 1, 9 / 16)
    w = w * 16 / 9
    at = places(shown(rugs=[(x, z, r)]), {"rug": (*rug(pack), [u.min(), w.min(), np.ptp(u), np.ptp(w)], 0, 1.2, 0)})["rug"]
    assert np.hypot(at["x"] - x, at["z"] - z) < .1 and at["h"] == pytest.approx(2 * r, abs=.12)


def test_the_app_asks_for_the_places(pack, call, new_film, block, shown):
    surface, photo, empty = shown([FIRST])
    shape, own, look = block
    id = new_film(files={"camera/room.png": surface, "backgrounds/room.png": photo, "camera/cleared.png": empty, "camera/own.png": own, "camera/look.png": look})
    room = {"shape": "camera/room.png", "image": "backgrounds/room.png", "empty": "camera/cleared.png", "cam": CAM, "box": BOX}
    props = {"a1": {"solid": {**shape, "shape": "camera/own.png", "look": "camera/look.png"}, "t": 10, "h": 1, "y": 0, "box": spot(pack, FIRST)}}
    status, found = call(f"/anystudio/seat/{id}", {"room": room, "props": props})
    assert status == 200 and np.hypot(found["a1"]["x"] - FIRST[0], found["a1"]["z"] - FIRST[1]) < .08
    assert call(f"/anystudio/seat/{id}", {"room": {**room, "shape": "camera/none.png"}, "props": props})[0] == 400
