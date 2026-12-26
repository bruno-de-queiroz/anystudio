"""The camera of a picture in a place with a known shape. The place is made up: a room with a pattern on its walls, drawn from any camera."""
import base64
import io
import json

import numpy as np
from PIL import Image
import pytest

import made

ROOM = {"yaw": 0, "pitch": 6, "dist": 4.5, "lens": 20, "ty": 1.3, "tx": 0, "tz": 0}
CAMERA = {"yaw": 24, "pitch": 12, "dist": 4, "lens": 30, "ty": 1.1, "tx": -.4, "tz": .3}


def drawn(inside, cam, seed=3, w=256, h=144):
    """What this camera sees of the room: the picture, and the points as the PNG of look.shape."""
    v = inside.opened(cam)[0]
    ys, xs = np.mgrid[0:h, 0:w] + .5
    scale = max(h / 20.25, w / 36) * cam["lens"]
    rays = np.stack([(xs - w / 2) / scale, -(ys - h / 2) / scale, np.ones((h, w))], -1) @ inside.facing(v[3], v[4])
    far = np.full((h, w), np.inf)
    for axis, sides in ((0, (-3, 4)), (1, (0, 3)), (2, (-3.5, 9))):
        for side in sides:
            with np.errstate(divide="ignore", invalid="ignore"):
                t = (side - v[axis]) / rays[..., axis]
            far = np.where((t > 0) & (t < far), t, far)
    points = v[:3] + rays * far[..., None]
    waves = np.random.default_rng(seed)
    colour = sum(np.sin(points @ waves.normal(0, 2.2, 3) + waves.uniform(0, 6))[..., None] * waves.uniform(-30, 30, 3) for _ in range(9)) + 128
    n = np.clip(np.concatenate([points[..., k] for k in range(3)], 1) * 1000 + 32768, 0, 65535).astype(np.uint16)
    shape = Image.fromarray(np.stack([n >> 8, n & 255, np.full_like(n, 255)], -1).astype(np.uint8))
    return Image.fromarray(np.clip(colour, 0, 255).astype(np.uint8)), shape, points


def moved(shape_points, cam, inside):
    """The same points as look.py gives them: around another middle, and turned."""
    turn, (x, z) = np.radians(35), (.8, -.6)
    c, s = np.cos(turn), np.sin(turn)
    p = shape_points - [x, 0, z]
    p = np.stack([p[..., 0] * c + p[..., 2] * s, p[..., 1], p[..., 2] * c - p[..., 0] * s], -1)
    v, far = inside.opened(cam)
    eye = v[:3] - [x, 0, z]
    v[:3] = [eye[0] * c + eye[2] * s, eye[1], eye[2] * c - eye[0] * s]
    v[3] += turn
    n = np.clip(np.concatenate([p[..., k] for k in range(3)], 1) * 1000 + 32768, 0, 65535).astype(np.uint16)
    return Image.fromarray(np.stack([n >> 8, n & 255, np.full_like(n, 255)], -1).astype(np.uint8)), inside.closed(v, far)


def test_a_camera_can_be_opened_and_closed(pack):
    assert pack.inside.closed(*pack.inside.opened(CAMERA)) == pytest.approx(CAMERA, abs=.02)


def test_the_camera_is_found_in_its_place_and_not_in_another(pack):
    inside = pack.inside
    photo, room, _ = drawn(inside, ROOM)
    picture, _, points = drawn(inside, CAMERA)
    shape, cam = moved(points, CAMERA, inside)
    got, right = inside.opened(inside.camera(shape, cam, picture, room, ROOM, photo))[0], inside.opened(CAMERA)[0]
    assert np.linalg.norm(got[:3] - right[:3]) < .25 and np.abs(got[3:5] - right[3:5]).max() < .04
    other = drawn(inside, CAMERA, seed=8)[0]
    assert inside.camera(shape, cam, other, room, ROOM, photo) is None


def test_a_view_with_a_known_camera_is_set_into_its_room_with_its_walls(pack):
    inside, look = pack.inside, pack.look
    _, _, points = drawn(inside, CAMERA, w=1024, h=576)
    v, _ = inside.opened(CAMERA)
    seen = (points - v[:3]) @ inside.facing(v[3], v[4]).T * [1, -1, 1] / 1.3  # as the depth model gives it, in another measure
    space = {"points": made.tensor(seen[None])}
    out = json.loads(pack.AnyStudioDepth().measure(space, json.dumps(CAMERA), 0)["ui"]["storyboard"][0])
    found, ok = inside.surface(Image.open(io.BytesIO(base64.b64decode(out["shape"]))))
    assert ok.all() and np.abs(found - points[2::4, 2::4]).max() < .2
    left, right, back, front = out["walls"]
    assert left == pytest.approx(-300, abs=8) and back == pytest.approx(-350, abs=8) and right is front is None


def test_the_node_gives_the_camera_or_only_the_names(pack, monkeypatch):
    answer = made.ANSWER
    assert set(json.loads(pack.AnyStudioFound().found(answer)["ui"]["storyboard"][0])) == {"items", "eye"}
    monkeypatch.setattr(pack.inside, "camera", lambda seen, cam, *rest: {"yaw": 1, "size": seen.size[0]})
    picture = made.tensor(np.zeros((1, 9, 16, 3)))
    out = json.loads(pack.AnyStudioFound().found(answer, *made.seen(pack.look.JOINTS), picture, picture, json.dumps(ROOM))["ui"]["storyboard"][0])
    assert out["room"]["cam"]["yaw"] == 1 and Image.open(io.BytesIO(base64.b64decode(out["shape"]))).size[0] == out["room"]["cam"]["size"]
