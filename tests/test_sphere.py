"""An open place on one green sheet, and the painted sheet as its panorama."""
import json

import numpy as np
import pytest
from PIL import Image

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
    return (picture == (0, 255, 0)).all(-1)


def test_the_photo_lies_in_the_middle_and_the_rest_is_empty(pack, sphere, taken):
    draft = sphere.sheet([(taken(CAM), CAM)], BALL)
    high, wide = draft.shape[:2]
    assert (wide, high) == (2368, 1024) and not wide % 32
    assert np.allclose(draft[high // 2, wide // 2], coloured(pack.inside.facing(np.radians(30), 0)[2]), atol=2)
    assert empty(draft[high // 2, [0, wide // 8, -1]]).all() and empty(draft[[0, -1]]).all()
    assert np.allclose(draft[:, :2 * sphere.MORE], draft[:, -2 * sphere.MORE:]), "both ends show the same"


def test_a_view_fills_what_the_photo_does_not_show_in_its_light(sphere):
    photo, view = (np.full((384, 672, 3), v, np.float32) for v in (100, 125))
    draft = sphere.sheet([(photo, CAM), (view, BACK)], None)
    assert np.allclose(draft[512, [sphere.MORE, 1184]], 100) and empty(draft).any()


def test_a_photo_that_the_model_moved_is_turned_back(pack, sphere, taken):
    spots = np.random.default_rng(3).uniform(0, 255, (24, 42, 3)).repeat(16, 0).repeat(16, 1).astype(np.float32)
    draft = sphere.sheet([(spots, CAM)], BALL)
    painted = np.where(empty(draft)[..., None], 90, draft)
    straight = sphere.closed(painted, draft)
    assert straight.shape == (1024, 2048, 3)
    moved = np.roll(painted, (-5, 11), (0, 1))
    assert np.abs(sphere.closed(moved, draft) - straight)[20:-20].max() < 1
    assert np.allclose(sphere.closed(painted, draft * 0 + (0, 255, 0)), straight), "without any photo nothing is turned"


def test_the_two_nodes_open_and_close_a_place(pack, taken, monkeypatch):
    monkeypatch.setattr(pack.paste, "tensor", lambda im: tensor(np.asarray(im, np.float32)[None] / 255))  # the tests run without torch
    picture = tensor(taken(CAM)[None] / 255)
    sheet, width, height, room = pack.AnyStudioUnwrap().unwrap(picture, room=json.dumps({"box": BALL, "views": [{"cam": CAM}]}))
    assert (width, height) == (2368, 1024)
    assert pack.AnyStudioWrap().wrap(sheet, room, sheet)[0].shape == (1, 1024, 2048, 3)


def test_the_workflow_paints_a_place_once(pack):
    g = pack.graphs.around(["a.png", "b.png"], {"box": BALL, "views": [{"cam": CAM}, {"cam": BACK}]}, 7)
    begin, rest = g["begin"]["inputs"], g["sample"]["inputs"]
    assert (begin["start_at_step"], begin["end_at_step"], rest["start_at_step"], rest["end_at_step"]) == (0, 3, 3, 6) and rest["latent_image"] == ["begin", 0], "one painting in two halves"
    assert g["first"]["inputs"]["model"] == ["around", 0] and g["rest"]["inputs"]["model"] == ["unet", 0], "the LoRA paints only the first half"
    assert g["image1"]["inputs"]["view2"] == ["picture2", 0] and g["made"]["inputs"]["images.image2"] == ["picture2", 0] and g["whole"]["inputs"]["draft"] == ["image1", 0]
    assert (g["text"]["inputs"]["width"], g["text"]["inputs"]["height"]) == (2368, 1024) and g["text"]["inputs"]["prompt"] == ["with_size", 0]
    asked = {"made": ("words", "{around}"), "alone": ("with_alone", "{alone}"), "size": ("with_size", "{size}")}
    assert all(g[put]["inputs"]["find"] == find and g[put]["inputs"]["replace"] == [name, 0] and find in pack.graphs.ALL_AROUND for name, (put, find) in asked.items())
    assert [g[name]["inputs"]["prompt"] for name in asked] == [pack.graphs.AROUND, pack.graphs.ALONE, pack.graphs.SIZE] and g["alone"]["inputs"]["images.image2"] == ["picture2", 0]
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


def test_an_open_place_says_which_file_is_missing(pack, call, new_film, tmp_path, monkeypatch):
    Image.new("RGB", (160, 90)).save(tmp_path / "pier.png")
    id = new_film(files={"backgrounds/pier.png": (tmp_path / "pier.png").read_bytes()})
    asked = {"pictures": [{"image": "backgrounds/pier.png", "cam": CAM}], "box": BALL, "seed": 7}
    monkeypatch.setattr(pack, "installed", lambda: {pack.graphs.MODELS["h3_around"]})
    status, g = call(f"/anystudio/room/{id}", asked)
    assert status == 200 and g["save"]["inputs"]["images"] == ["whole", 0]
    monkeypatch.setattr(pack, "installed", set)
    status, answer = call(f"/anystudio/room/{id}", asked)
    assert status == 400 and pack.graphs.MODELS["h3_around"] in answer["error"]
