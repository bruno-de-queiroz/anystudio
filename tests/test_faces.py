"""Small faces: finding the head, and putting the new one back."""
import json

import numpy as np
import pytest
from PIL import Image, ImageDraw, ImageFilter

SIZE = (1376, 736)


@pytest.fixture(scope="module")
def faces(pack):
    return pack.faces


def person(x, y, tall=60, away=False, box=None):
    """Somebody as the pose model gives them: a head this tall at x, y, seen from the front."""
    s, z = tall / 1.45 / 1.55 / .12, .12 if away else -.12
    three = np.zeros((70, 3))
    three[0], three[1], three[2], three[3], three[4], three[69] = (0, .02, z), (.03, -.02, z * .8), (-.03, -.02, z * .8), (.08, 0, 0), (-.08, 0, 0), (0, .16, 0)
    return {"pred_keypoints_3d": three, "pred_keypoints_2d": three[:, :2] * s + (x, y), "bbox": box or [x - tall, y - tall, x + tall, y + 5 * tall]}


def item(name, box):
    return {"t": "Character", "n": name, "b": [box[0] / SIZE[0], box[1] / SIZE[1], (box[2] - box[0]) / SIZE[0], (box[3] - box[1]) / SIZE[1]]}


def test_everybody_is_asked_for_by_name(faces):
    q = faces.question([("Mara", "woman"), ("Ben", "small boy")])
    assert "- Mara (woman)" in q and "- Ben (small boy)" in q


def test_a_name_finds_its_body(faces):
    a, b = person(300, 200), person(900, 200)
    items = [item("Mara (woman)", a["bbox"]), item("ben", b["bbox"])]
    assert faces.find("Mara", items, [a, b], *SIZE) is a and faces.find("Ben", items, [a, b], *SIZE) is b
    assert faces.find("Zoe", items, [a, b], *SIZE) is None and faces.find("Mara", items, [], *SIZE) is None
    assert faces.find("Mara", [item("Mara", [0, 500, 60, 700])], [a, b], *SIZE) is None, "nobody stands there"


def test_two_names_on_one_body_are_left_alone(faces):
    a, same = person(300, 200), person(302, 201)
    assert faces.find("Mara", [item("Mara", a["bbox"])], [a, same], *SIZE) is None


def test_the_part_to_paint(faces):
    spot = faces.head(person(600, 300), *SIZE)
    l, t, r, b = spot["part"]
    assert r - l == b - t and abs(r - l - 195) < 5 and abs(spot["head"][0] - 600) < 2 and abs(spot["head"][2] - 60) < 2
    l, t, r, b = faces.head(person(20, 15), *SIZE)["part"]
    assert (l, t) == (0, 0), "it stays inside the picture"
    assert json.loads(json.dumps(spot)) == spot


@pytest.mark.parametrize("who", [dict(away=True), dict(tall=300), dict(tall=5), dict(x=-40)])
def test_nothing_to_paint(faces, who):
    assert faces.head(person(**{"x": 600, "y": 300, **who}), *SIZE) is None


def scene(blur=0):
    im = Image.new("RGB", SIZE, (150, 140, 130))
    px = np.asarray(im, dtype=np.int16) + np.random.default_rng(1).integers(-40, 40, (SIZE[1], SIZE[0], 1))
    im = Image.fromarray(np.clip(px, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1))
    return im.filter(ImageFilter.GaussianBlur(blur)) if blur else im


def painted(sharp, spot, light=0):
    """What the model gives back: the same part, sharp, with a new face, maybe in another light."""
    p = sharp.crop(spot["part"]).resize((1024, 1024), Image.LANCZOS)
    d = ImageDraw.Draw(p)
    for k in range(400, 624, 16):
        d.rectangle((k, 400, k + 7, 624), fill=(250, 240, 230))
    return Image.fromarray(np.clip(np.asarray(p, dtype=np.int16) + light, 0, 255).astype(np.uint8))


def lines(im):
    a = np.asarray(im.convert("L"), dtype=float)[270:310, 575:625]
    return np.abs(np.diff(a, axis=1)).mean()


def test_only_the_head_is_new(faces):
    im, spot = scene(), faces.head(person(600, 300), *SIZE)
    out = faces.put(im, painted(im, spot, 15), spot)
    new = np.abs(np.asarray(out, dtype=int) - np.asarray(im, dtype=int)).max(2) > 8
    ys, xs = np.nonzero(new)
    assert new.any() and xs.min() > 530 and xs.max() < 670 and ys.min() > 215 and ys.max() < 370


def test_a_face_out_of_focus_stays_out_of_focus(faces):
    spot = faces.head(person(600, 300), *SIZE)
    sharp, soft = (faces.put(scene(b), painted(scene(), spot), spot) for b in (0, 5))
    assert lines(soft) < lines(sharp) * .4


def test_the_parts_of_the_workflow(pack, faces, monkeypatch):
    monkeypatch.setattr(pack.paste, "tensor", lambda im: im)  # the tests run without torch
    monkeypatch.setattr(pack.paste, "picture", lambda im: im)
    a, im = person(600, 300), scene()
    image, answer = im, json.dumps([{"type": "person", "name": "Mara", "box": [v * 1000 / SIZE[i % 2] for i, v in enumerate(a["bbox"])]}])
    part, spot = pack.AnyStudioHead().cut(image, answer, {"frames": [[a]]}, "Mara")
    node = pack.AnyStudioFace()
    assert part.size == (1024, 1024) and node.check_lazy_status(image, spot) == ["painted"]
    assert node.put(image, spot, part)[0].size == image.size
    _, none = pack.AnyStudioHead().cut(image, answer, {"frames": [[a]]}, "Ben")
    assert none == "null" and node.check_lazy_status(image, none) == [] and node.put(image, none)[0] is image
