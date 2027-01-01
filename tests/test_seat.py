"""The props of a scenario stand where its photo shows them: a room with blocks in it whose places are known is measured without a mistake, and they are found again."""
import base64
import io
import json

import numpy as np
import made
import pytest
from PIL import Image

CAM = {"yaw": 8, "pitch": 6, "dist": 4.2, "lens": 22, "ty": .8}
BOX = {"a": 0, "x": [-250, 250], "z": [-250, 400], "h": 260}
WALLS = np.array([BOX["x"], [0, BOX["h"]], BOX["z"]]).T / 100
LOW, HIGH = np.array([(-.4, 0, -.3), (.4, 1, .3)])  # a block .8 wide and .6 deep, 1 high
GRID = 200
FIRST, SECOND = (-1.1, -.9, 25, 1.1), (.9, -1.2, 340, .8)


def through(eye, ways, low, high):
    """How far a ray goes to a block and out of it again."""
    with np.errstate(divide="ignore", invalid="ignore"):
        a, b = (low - eye) / ways, (high - eye) / ways
    return np.minimum(a, b).max(-1), np.maximum(a, b).min(-1)


def rays(pack, v):
    high, wide = pack.seat.HIGH, pack.seat.WIDE
    s = max(high / 20.25, wide / 36) * np.exp(v[5])
    x, y = np.meshgrid((np.arange(wide) + .5 - wide / 2) / s, (high / 2 - np.arange(high) - .5) / s)
    return np.stack([x, y, np.ones_like(x)], -1) @ pack.inside.facing(v[3], v[4])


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
        ways, eye = rays(pack, v) + 1e-9, v[:3]
        far = through(eye, ways, *WALLS)[1]
        photo = np.full((*far.shape, 3), 170, np.uint8)
        for x, z, r in rugs:
            at = eye + far[..., None] * ways
            photo[(at[..., 1] < .01) & (np.hypot(at[..., 0] - x, at[..., 2] - z) < r)] = 60, 60, 160
        for x, z, turn, tall, *longer in blocks:
            size = np.array([longer[0] if longer else 1, 1, 1]) * tall
            s, c = np.sin(np.radians(turn)), np.cos(np.radians(turn))
            local = lambda p: np.stack([p[..., 0] * c - p[..., 2] * s, p[..., 1], p[..., 0] * s + p[..., 2] * c], -1)
            near, out = through(local(eye - (x, 0, z)), local(ways), LOW * size, HIGH * size)
            on = (near < out) & (near < far)
            far, photo[on] = np.where(on, near, far), 40
        points = eye + far[..., None] * ways
        return png(pack.solid.packed(points, np.ones(far.shape, bool))), png(photo), png(np.full_like(photo, 170))
    return take


def spot(pack, place):
    """The box of a block in the photo, 0 to 1."""
    v = pack.inside.opened(CAM)[0]
    x, z, turn, tall, *longer = place
    corners = np.array([(x, y, z) for x in (LOW[0], HIGH[0]) for y in (0, 1) for z in (LOW[2], HIGH[2])]) * tall * (longer[0] if longer else 1, 1, 1)
    x, y, _ = pack.inside.project(pack.seat.turned(corners, turn) + (x, 0, z), v, 1, 9 / 16)
    x, y = np.clip(x, 0, 1), np.clip(y * 16 / 9, 0, 1)
    return [x.min(), y.min(), np.ptp(x), np.ptp(y)]


@pytest.fixture(scope="module")
def places(pack):
    def find(seen, props, labels=None):
        surface, photo, empty = seen
        read = lambda shape, own, look, *rest: (shape, pack.inside.surface(opened(own)), opened(look).convert("RGBA"), *rest)
        return pack.seat.places(pack.inside.surface(opened(surface)), opened(photo), opened(empty), CAM, BOX, {k: read(*p) for k, p in props.items()}, labels)
    return find


def test_each_block_is_found_where_it_stands(pack, block, shown, places):
    guess = {"first": (*block, spot(pack, FIRST), 0), "second": (*block, spot(pack, SECOND), 0)}
    found = places(shown([FIRST, SECOND]), guess)
    for id, (x, z, turn, tall) in {"first": FIRST, "second": SECOND}.items():
        at = found[id]
        assert np.hypot(at["x"] - x, at["z"] - z) < .08, id
        assert abs((at["t"] - turn + 90) % 180 - 90) < 8 and at["h"] == pytest.approx(tall, abs=.04), id


def test_what_the_photo_does_not_show_has_no_place(pack, block, shown, places):
    assert places(shown([FIRST]), {"second": (*block, spot(pack, SECOND), 0)}) == {}


def test_a_block_is_as_wide_as_the_photo_shows_it(pack, block, shown, places):
    shape, *rest = block
    surface, look = rest
    points, there = pack.inside.surface(opened(surface))
    slim = {**shape, "wide": .65}, png(pack.solid.packed(points * (.65 / .8, 1, 1), there)), look
    seen = shown([FIRST])
    at = places(seen, {"first": (*slim, spot(pack, FIRST), 0)}, np.uint8(np.asarray(opened(seen[1]))[..., 0] < 100))["first"]
    assert np.hypot(at["x"] - FIRST[0], at["z"] - FIRST[1]) < .08 and at["form"][0] == pytest.approx(.8, abs=.06)


def test_nothing_goes_through_a_wall(pack):
    walls = pack.seat.Walls(BOX)
    assert walls.out((0, 0, 0, 1, .8, .6)) == 0
    assert walls.out((2.3, 0, 0, 1, .8, .6)) == pytest.approx(.2)
    corner = pack.seat.Walls({**BOX, "loop": [(-250, -250), (250, -250), (250, 0), (0, 0), (0, 400), (-250, 400)]})
    assert corner.out((-1, 2, 0, 1, .8, .6)) == 0 and corner.out((1, 2, 0, 1, .8, .6)) > .5
    assert corner.before((-1, -2.2, 3, 1, .8, .6), 0) == (pytest.approx(-.02, abs=.03), pytest.approx(3), pytest.approx(.3))


def test_a_block_that_the_photo_shows_in_the_wall_stands_before_it(pack, block, shown, places):
    seen = shown([(2.2, .6, 270, 1)])
    at = places(seen, {"first": (*block, spot(pack, (2.2, .6, 270, 1)), 0)})["first"]
    size = [at["h"], *(at["h"] * v for v in at["form"])]
    assert pack.seat.Walls(BOX).out((at["x"], at["z"], at["t"], *size)) < .04 and at["z"] == pytest.approx(.6, abs=.12)


def test_only_a_long_block_that_stands_askew_in_the_wall_is_set_straight(pack, block, shown, places, monkeypatch):
    monkeypatch.setattr(pack.seat, "WORSE", 9)
    shape, surface, look = block
    points, there = pack.inside.surface(opened(surface))
    long = {**shape, "wide": 1.36}, png(pack.solid.packed(points * (1.7, 1, 1), there)), look
    turn = lambda props, at: abs((places(shown([at]), {"first": (*props, spot(pack, at), 0)})["first"]["t"] - 270 + 90) % 180 - 90)
    straight, askew = turn(long, (2.2, .6, 245, .9, 1.7)), turn(block, (2.2, .6, 245, .9))
    assert (straight, askew) == (pytest.approx(0, abs=1), pytest.approx(20, abs=5))


def test_a_thing_stands_on_top_of_what_carries_it(pack, block, shown, places):
    x, z, turn, tall = FIRST
    box = spot(pack, FIRST)
    small = [box[0] + box[2] * .4, box[1] - .05, box[2] * .2, .07]
    props = {"table": (*block, box, 0), "vase": (*block, small, tall + .2), "lamp": (*block, small, tall + 1)}
    assert pack.seat.carriers("vase", props) == ["table"] and pack.seat.carriers("table", props) == []
    seen = shown([FIRST])
    labels = (np.asarray(opened(seen[1]))[..., 0] < 100).astype(np.uint8)
    high, wide = labels.shape
    left, top = int(small[0] * wide), int(small[1] * high)
    labels[top:top + int(.07 * high), left:left + int(small[2] * wide)] = 2
    found = places(seen, {k: props[k] for k in ("table", "vase")}, labels)
    assert found["table"]["y"] == 0 and found["vase"]["y"] == pytest.approx(found["table"]["h"], abs=.002)


def test_a_thing_can_be_hidden_by_another_but_not_stand_before_it(pack, block, shown):
    seen = shown([FIRST])
    surface, photo, empty = pack.inside.surface(opened(seen[0])), opened(seen[1]), opened(seen[2])
    shape, look = block[0], opened(block[2]).convert("RGBA")
    first = np.asarray(photo)[..., 0] < 100
    x, z, turn, tall = FIRST
    left = first & (np.cumsum(first, 1) < np.asarray(photo).shape[1] / 20)
    found = pack.seat.Seen(photo, left, first & ~left, pack.seat.changed(photo, empty), surface, pack.inside.opened(CAM)[0])
    sides = pack.seat.sides_of(shape, pack.inside.surface(opened(block[1])), look)
    off = []
    for far in (1, 9):
        found.far[found.others] = far
        off.append(found.misfit(sides, shape, np.array([x, z, turn, tall, .8 * tall, .6 * tall]), 0))
    assert found.others.any() and off[0] < off[1] - .2


def test_every_prop_gets_the_outlines_of_its_name(pack):
    grid = lambda *at: np.stack([np.pad(np.ones((h, w), bool), ((y, 90 - y - h), (x, 160 - x - w))) for x, y, w, h in at]) if at else np.zeros((0, 90, 160), bool)
    box = lambda x, y, w, h: [x / 160, y / 90, w / 160, h / 90]
    props = [{"name": "Workbench with plant", "box": box(10, 30, 60, 40)}, {"name": "stool", "box": box(100, 50, 20, 20)}, {"name": "stool", "box": box(130, 50, 20, 20)}, {"name": "lamp", "box": box(80, 0, 10, 30)}]
    assert pack.seat.asked(props) == ["workbench", "plant", "stool", "lamp"]
    masks = {"workbench": grid((10, 40, 60, 30)), "plant": grid((20, 28, 10, 12), (140, 0, 10, 10)), "stool": grid((131, 51, 19, 19), (99, 50, 20, 20)), "lamp": grid()}
    found = pack.seat.labelled(props, masks, 160, 90)
    assert [found[y, x] for x, y in ((30, 60), (25, 30), (110, 60), (140, 60), (145, 5), (85, 10))] == [1, 1, 2, 3, 0, 0]
    out = pack.AnyStudioOutlines().label(np.zeros((1, 90, 160, 3)), json.dumps(props), **{f"masks{k}": made.tensor(m.astype(np.float32)) for k, m in enumerate(masks.values(), 1)})
    assert (np.asarray(opened(base64.b64decode(json.loads(out["ui"]["storyboard"][0])["outlines"]))) == found).all()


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
    at = places(shown(rugs=[(x, z, r)]), {"rug": (*rug(pack), [u.min(), w.min(), np.ptp(u), np.ptp(w)], 0)})["rug"]
    assert np.hypot(at["x"] - x, at["z"] - z) < .1 and at["h"] == pytest.approx(2 * r, abs=.12)


def test_the_app_asks_for_the_places(pack, call, new_film, block, shown):
    surface, photo, empty = shown([FIRST])
    shape, own, look = block
    id = new_film(files={"camera/room.png": surface, "backgrounds/room.png": photo, "camera/cleared.png": empty, "camera/own.png": own, "camera/look.png": look})
    room = {"shape": "camera/room.png", "image": "backgrounds/room.png", "empty": "camera/cleared.png", "cam": CAM, "box": BOX}
    props = {"a1": {"solid": {**shape, "shape": "camera/own.png", "look": "camera/look.png"}, "y": 0, "box": spot(pack, FIRST)}}
    status, found = call(f"/anystudio/seat/{id}", {"room": room, "props": props})
    assert status == 200 and np.hypot(found["a1"]["x"] - FIRST[0], found["a1"]["z"] - FIRST[1]) < .08
    outlines = base64.b64encode(png(np.uint8(np.asarray(opened(photo))[..., 0] < 100))).decode()
    again = call(f"/anystudio/seat/{id}", {"room": room, "props": props, "outlines": outlines})[1]
    assert np.hypot(again["a1"]["x"] - FIRST[0], again["a1"]["z"] - FIRST[1]) < .08 and len(again["a1"]["form"]) == 2
    assert call(f"/anystudio/seat/{id}", {"room": {**room, "shape": "camera/none.png"}, "props": props})[0] == 400
