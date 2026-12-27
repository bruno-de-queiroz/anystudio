"""An open place as a strip, its ground and its sky on one sheet, and the sheet put together to its panorama."""
import json

import numpy as np
import pytest

from made import tensor

CAM = {"yaw": 30, "pitch": 4, "dist": 5, "lens": 20, "ty": 1.4}
BACK = {**CAM, "yaw": 210}
BALL = {"ball": {"x": 0, "z": 400, "r": 2000}}


@pytest.fixture(scope="module")
def sphere(pack):
    return pack.sphere


@pytest.fixture(scope="module")
def taken(pack):
    """What a camera sees when every way it looks has its own colour."""
    def take(cam, w=672, h=384):
        v = pack.inside.opened(cam)[0]
        right, up, ahead = pack.inside.facing(v[3], v[4])
        s = max(h / 20.25, w / 36) * cam["lens"]
        x, y = np.meshgrid((np.arange(w) + .5 - w / 2) / s, (h / 2 - np.arange(h) - .5) / s)
        return coloured(ahead + x[..., None] * right + y[..., None] * up)
    return take


def coloured(ways):
    return (120 + 100 * ways / np.linalg.norm(ways, axis=-1, keepdims=True)).astype(np.float32)


def empty(picture):
    return (picture[..., 1] < 5) & (picture[..., 0] > 250)


def test_every_piece_lies_on_the_steps_of_the_model(sphere):
    for width in (1024, 1536, 2048):
        (wide, high), pieces = sphere._layout(width)
        assert not any(v % 16 for piece in pieces.values() for v in piece) and wide * (1 - sphere.SHARE) == width
        assert all(x >= 0 and x + w <= wide and y + h < high for x, y, w, h in pieces.values())
        x, y, w, _ = pieces["ground"]
        assert x >= wide * sphere.SHARE and x + w < pieces["sky"][0] and y > sum(pieces["strip"][1::2]), "the ends that are tied together have only paper below them"


def test_the_photo_lies_in_the_middle_and_the_rest_is_empty(pack, sphere, taken):
    draft, free = sphere.sheet([(taken(CAM), CAM)], BALL)
    x, y, w, h = sphere._layout(sphere.WIDE)[1]["strip"]
    strip, open_ = draft[y:y + h, x:x + w], free[y:y + h, x:x + w, 0]
    row = round(h * sphere.ABOVE / (sphere.ABOVE + sphere.BELOW))
    assert np.allclose(strip[row, w // 2], coloured(pack.inside.facing(np.radians(30), 0)[2]), atol=2)
    assert empty(strip[row, [0, w // 8, -1]]).all() and open_[row, w // 2] < 170 < open_[row, 0] == 255
    assert np.allclose(draft[2, 2], pack.sphere.PAPER) and free[2, 2, 0] == 0, "the table is never painted"
    assert np.allclose(strip[:, :300], strip[:, w - round(w * sphere.SHARE):][:, :300]), "both ends show the same"


def test_a_view_fills_what_the_photo_does_not_show_in_its_light(sphere):
    photo, view = (np.full((384, 672, 3), v, np.float32) for v in (100, 125))
    draft, _ = sphere.sheet([(photo, CAM), (view, BACK)], None)
    x, y, w, h = sphere._layout(sphere.WIDE)[1]["strip"]
    assert np.allclose(draft[y + h // 2, x + round(w * sphere.SHARE / 2)], 100) and empty(draft[y:y + h, x:x + w]).any()


def test_put_together_it_goes_all_the_way_around(sphere):
    (wide, high), pieces = sphere._layout(sphere.WIDE)
    painted = np.zeros((high, wide, 3), np.float32)
    for name, (x, y, w, h) in pieces.items():
        painted[y:y + h, x:x + w] = coloured(sphere._ways(name, w, h))
    out = sphere.closed(painted)
    assert out.shape == (768, 1536, 3)
    across, up = np.meshgrid(((np.arange(1536) + .5) / 768 - 1) * np.pi, (.5 - (np.arange(768) + .5) / 768) * np.pi)
    assert np.abs(out - coloured(np.stack([np.sin(across) * np.cos(up), np.sin(up), np.cos(across) * np.cos(up)], -1))).max() < 3


def test_the_two_nodes_open_and_close_a_place(pack, taken, monkeypatch):
    monkeypatch.setattr(pack.paste, "tensor", lambda im: tensor(np.asarray(im, np.float32)[None] / 255))  # the tests run without torch
    picture = tensor(taken(CAM)[None] / 255)
    sheet, width, height, room, free = pack.AnyStudioUnwrap().unwrap(picture, room=json.dumps({"box": BALL, "views": [{"cam": CAM}]}))
    assert (width, height) == (1920, 1056) and free.shape == (1, 1056, 1920) and free.max() == 1
    assert pack.AnyStudioWrap().wrap(sheet, room)[0].shape == (1, 768, 1536, 3)


def test_the_workflow_paints_a_place_once(pack):
    g = pack.graphs.around(["a.png", "b.png"], {"box": BALL, "views": [{"cam": CAM}, {"cam": BACK}]}, 7)
    assert sum(n["class_type"].startswith("KSampler") for n in g.values()) == 1 and g["image1"]["inputs"]["view2"] == ["picture2", 0]
    assert g["size"]["inputs"] == {"samples": ["draft", 0], "mask": ["image1", 4]} and g["cache"]["inputs"]["model"] == ["ends", 0]
    assert g["words"]["inputs"]["find"] == "{around}" and g["both"]["inputs"]["find"] == "{under}" and g["text"]["inputs"]["prompt"] == ["both", 0]
    assert [k for k in g["text"]["inputs"] if k.startswith("images.")] == ["images.image_1"]
    assert all(link[0] in g for n in g.values() for link in n["inputs"].values() if isinstance(link, list))


def test_the_horizon_is_found_over_rough_ground(pack):
    y, x = np.mgrid[0:180, 0:320]
    rays = np.stack([(x - 160) / 200, (y - 90) / 200, np.ones_like(x, float)], -1)
    tilt = np.radians(5)
    up = np.array([0, -np.cos(tilt), -np.sin(tilt)])
    deep = 1.6 / np.maximum(-rays @ up, 1e-3)
    bumps = 1 + .1 * np.random.default_rng(1).random(deep.shape) * (np.arange(320) % 7 < 2)
    points = np.where((deep < 60)[..., None], rays * (deep / bumps)[..., None], np.inf)
    leaning = np.tile(np.array([0, -np.cos(.35), -np.sin(.35)]), (180, 320, 1))
    found = pack.look.horizon(points, leaning)
    assert np.degrees(np.arccos(found @ (up * pack.look.FLIP))) < .5
    assert pack.look.horizon(np.full_like(points, np.inf), leaning) is None
