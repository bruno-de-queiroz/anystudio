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


def test_an_even_area_says_nothing_about_focus(faces):
    flat = Image.new("RGB", (200, 200), (90, 90, 90))
    assert faces.softness(flat, flat, np.ones((200, 200), bool)) == 0


# clips

N = 60


def tiny(cuts=()):
    rng = np.random.default_rng(2)
    a = np.concatenate([np.full((e - s, 20, 30), 60 + 90 * (i % 2), dtype=np.float32) for i, (s, e) in enumerate(zip([0, *cuts], [*cuts, N]))])
    return a + rng.normal(0, 1, a.shape)


def test_the_moments_of_a_clip(pack):
    t = pack.track
    assert t.moments(tiny(), 4) == {"at": [0, 20, 39, 59], "shots": [0], "n": N}
    seen = t.moments(tiny([10, 40]), 4)
    assert seen["shots"] == [0, 10, 40] and len(seen["at"]) == 4 and all(any(s <= a < e for a in seen["at"]) for s, e in ((0, 10), (10, 40), (40, 60)))
    assert len(t.moments(tiny(range(5, 60, 5)), 4)["at"]) == 4, "never more than there are questions for"
    assert t.moments(tiny()[:1], 3) == {"at": [0, 0, 0], "shots": [0], "n": 1}


def walk(t, at, seen_in, x=lambda k: 300 + 5 * k, tall=60, away=lambda k: False, cuts=(0,)):
    """Mara walks to the right. Gives her way as follow makes it."""
    body = lambda k: person(x(k), 300, tall, away(k))
    seen = {"at": at, "shots": list(cuts), "n": N}
    found = t.boxes(seen, [[item("Mara", body(k)["bbox"])] if k in seen_in else [] for k in at], ["Mara"])
    people = [[{**body(k), "bbox": [f["Mara"][0] * SIZE[0], f["Mara"][1] * SIZE[1], (f["Mara"][0] + f["Mara"][2]) * SIZE[0], (f["Mara"][1] + f["Mara"][3]) * SIZE[1]]}] if f else [] for k, f in zip(range(0, N, t.STEP), found)]
    return t.follow("Mara", found, people, seen, *SIZE)


def test_a_head_is_followed_between_the_moments(pack):
    way = walk(pack.track, [0, 59], [0, 59])
    assert len(way) == N and all(abs(w[3] - (300 + 5 * k)) < 12 and w[6] == 1 for k, w in enumerate(way))
    assert all(w[0] <= w[3] <= w[0] + w[2] and w[1] <= w[4] <= w[1] + w[2] for w in way), "the head is in its square"


def test_who_leaves_is_no_longer_followed(pack):
    way = walk(pack.track, [0, 30, 59], [0, 30])
    assert way[20][6] == 1 and way[57][6] < .05


def test_a_cut_is_not_walked_across(pack):
    way = walk(pack.track, [5, 25, 35, 55], [5, 25, 35, 55], x=lambda k: 300 if k < 30 else 1000, cuts=(0, 30))
    assert abs(way[29][3] - 300) < 3 and abs(way[30][3] - 1000) < 3


@pytest.mark.parametrize("how", [dict(tall=200), dict(away=lambda k: True), dict(seen_in=[])])
def test_clips_with_nothing_to_paint(pack, how):
    assert walk(pack.track, [0, 59], **{"seen_in": [0, 59], **how}) is None


def test_the_new_heads_of_a_clip(pack, monkeypatch):
    t = pack.track
    way = walk(t, [0, 59], [0, 59])
    way[40][6] = 0
    clip = np.stack([np.asarray(scene())] * N)
    get = lambda k, l, t, s: clip[k, t:t + s, l:l + s]
    part = t.cut(get, way)
    assert part.shape == (N, t.SIDE, t.SIDE, 3)
    new = part.copy()
    new[:, 200:440, 200:440] = np.where((np.arange(240) // 12 % 2)[:, None, None], 250, 20)
    done = t.back(get, new, way, SIZE)
    assert set(done) == set(range(N)) - {40}
    l, top, s = (int(v) for v in way[10][:3])
    change = np.abs(done[10].astype(int) - get(10, l, top, s)).max(2)
    assert change[s // 2 - 20:s // 2 + 20, s // 2 - 20:s // 2 + 20].mean() > 30 and change[:8].max() < 8 and change[-8:].max() < 8
    assert t.back(get, new, [[*w[:6], 0] for w in way], SIZE) == {}


def test_the_parts_of_the_clip_workflow(pack, monkeypatch):
    class Clip(np.ndarray):
        def cpu(self): return self
        def numpy(self): return np.asarray(self)
        def clone(self): return self.copy()
    monkeypatch.setattr(pack.paste, "clip", lambda a: (a.astype(np.float32) / 255).view(Clip))
    images = pack.paste.clip(np.stack([np.asarray(scene().resize((688, 368)))] * 24))
    frames, seen = pack.AnyStudioMoments().pick(images, 3)
    assert len(frames) == 3 and json.loads(seen)["shots"] == [0]
    said = json.dumps([{"type": "person", "name": "Mara", "box": [400, 300, 500, 900]}])
    some, boxes, found = pack.AnyStudioWay().way(images, seen, '["Mara"]', answer0=said, answer1=said, answer2="nobody")
    assert len(some) == len(boxes) == 8 and boxes[0] == [{"x": 275, "y": 110, "width": 69, "height": 221}] and boxes[-1] == []
    pose = {"frames": [[person(310, 140, 40, box=[b["x"], b["y"], b["x"] + b["width"], b["y"] + b["height"]]) for b in f] for f in boxes]}
    part, way = pack.AnyStudioFollow().follow(images, seen, found, pose, "Mara")
    node = pack.AnyStudioFaces()
    assert part.shape == (24, 640, 640, 3) and node.check_lazy_status(images, way) == ["painted"]
    out = node.put(images, way, pack.paste.clip(np.full((24, 640, 640, 3), 255, np.uint8)))[0]
    assert (out[0] != images[0]).any() and (out[-1] == images[-1]).all()
    part, way = pack.AnyStudioFollow().follow(images, seen, found, pose, "Ben")
    assert way == "null" and len(part) == 1 and node.check_lazy_status(images, way) == [] and node.put(images, way)[0] is images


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
