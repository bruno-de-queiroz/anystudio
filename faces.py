"""Small faces are painted again, big, and put back. Where the heads are comes from the pose model, who is who from the vision model."""
import math
import re

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

try:
    from . import paste
except ImportError:
    import paste

BIG = 256  # a head this tall, in pixels, is painted well by every model at once
SOFT = 2.2  # how soft, in pixels of a picture 1376 wide, a person in focus may be


def question(who):
    people = "\n".join(f"- {n} ({what})" for n, what in who)
    return (f"These people may be in the picture:\n{people}\n"
            'Find each of them. Answer with JSON only: [{"type": "person", "name": "...", "box": [left, top, right, bottom]}]. The box goes around the whole body, in numbers from 0 to 1000 '
            "across the width and height of the picture. Every person is listed once, with the name exactly as above. Leave out who is not in the picture.")


def _over(a, b):
    w, h = min(a[2], b[2]) - max(a[0], b[0]), min(a[3], b[3]) - max(a[1], b[1])
    i = max(0, w) * max(0, h)
    return i / max(1, (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i)


def named(name, items):
    """The box of this person in the vision model's answer, in 0..1."""
    plain = lambda n: n.strip().lower()
    return next((i["b"] for i in items if i["t"] == "Character" and plain(name) in (plain(i["n"]), plain(re.sub(r"\(.*", "", i["n"])))), None)


def find(name, items, people, width, height):
    """The person of the pose model who has this name in the vision model's answer."""
    b = named(name, items)
    if b is None or not people:
        return None
    x, y, w, h = b
    box = [x * width, y * height, (x + w) * width, (y + h) * height]
    best = max(people, key=lambda p: _over(box, p["bbox"]))
    # two names on one body: nobody can say whose face it is, and a wrong face is worse than an unclear one
    at = lambda p: np.asarray(p["pred_keypoints_2d"], dtype=float)[[0, 3, 4]]
    wide = max(4.0, float(np.ptp(np.asarray(best["pred_keypoints_2d"], dtype=float)[[0, 3, 4, 69]], axis=0).max()))
    if _over(box, best["bbox"]) <= .3 or any(p is not best and np.abs(at(p) - at(best)).max() < wide * .6 for p in people):
        return None
    return best


def where(person):
    """The middle of the head, its height, and how far the face looks away from the camera (-1 at it, 1 away)."""
    k2, k3 = np.asarray(person["pred_keypoints_2d"], dtype=float), np.asarray(person["pred_keypoints_3d"], dtype=float)
    ears2, ears3 = k2[3:5].mean(0), k3[3:5].mean(0)
    # the size comes from the body in space, so a head that is bent down or turned is not measured too small
    scale = np.linalg.norm(k2[[0, 3, 4, 69]] - k2[[0, 3, 4, 69]].mean(0)) / max(1e-6, np.linalg.norm((k3[[0, 3, 4, 69]] - k3[[0, 3, 4, 69]].mean(0))[:, :2]))
    tall = 1.45 * np.linalg.norm(k3[0] - ears3) * scale * 1.55
    x, y = (ears2 * .65 + k2[0] * .35) - np.array([0, .12 * tall])
    return float(x), float(y), float(tall), float((k3[0] - ears3)[2] / max(1e-6, np.linalg.norm(k3[0] - ears3)))


def head(person, width, height):
    """Where the head is, and the square part of the picture to paint. None when there is nothing to do: the face is not seen, or it is big already."""
    x, y, tall, away = where(person)
    if away > .55 or tall >= BIG or tall < 8 or not (0 < x < width and 0 < y < height):
        return None
    side = int(min(width, height, max(96, round(3.2 * tall))))
    l, t = (int(min(max(0, round(c - side / 2)), n - side)) for c, n in ((x, width), (y, height)))
    return {"part": [l, t, l + side, t + side], "head": [round(x, 1), round(y, 1), round(tall, 1)]}


def _grey(im):
    return np.asarray(im.convert("L"), dtype=np.float32)


def softness(was, now, there):
    """By how many pixels the new picture has to be blurred to be as soft as the old one, looked at only where there is True."""
    a, b = _grey(was), _grey(now)
    fine = lambda i: i - nd.gaussian_filter(i, 6)
    if np.abs(fine(b))[there].mean() < 1.5:  # an even area is as smooth in focus as out of it
        return 0.0
    a, tries = fine(a), np.arange(0, 6.1, .5)
    return float(min(tries, key=lambda s: abs(np.abs(a[there]).mean() - np.abs(fine(nd.gaussian_filter(b, s)))[there].mean())))


def masks(side, x, y, tall):
    """For a head in a square: how much of the new picture is used (soft at the edge), what is around the head, and the shoulders under it."""
    mask = Image.new("L", (side, side))
    ImageDraw.Draw(mask).ellipse((x - .72 * tall, y - .8 * tall, x + .72 * tall, y + .8 * tall), fill=255)
    around = np.asarray(mask.filter(ImageFilter.MaxFilter(2 * max(1, round(tall * .1)) + 1))) == 0
    body = around & (np.hypot(*(np.mgrid[:side, :side] - np.array([y + 1.2 * tall, x])[:, None, None])) < 1.1 * tall)
    return np.asarray(mask.filter(ImageFilter.GaussianBlur(max(1, tall * .12))), dtype=np.float32)[..., None] / 255, around, body


def put(whole, painted, spot):
    """The painted head goes back, in the light of the old picture, and as soft as the camera's focus leaves this person."""
    l, t, r, b = spot["part"]
    x, y, tall = spot["head"]
    was = whole.crop((l, t, r, b))
    now = paste.aligned(was.resize(painted.size, Image.LANCZOS), painted).resize(was.size, Image.LANCZOS)
    m, around, body = masks(r - l, x - l, y - t, tall)
    old, new = (np.asarray(i, dtype=np.float32) for i in (was, now))
    if around.any():
        new = new + np.clip(np.median((old - new)[around], 0), -25, 25)
    out_of_focus = softness(was, now, body) if body.sum() > 60 else 0
    if out_of_focus > SOFT * math.sqrt(whole.width * whole.height / (1376 * 736)):
        new = nd.gaussian_filter(new, (out_of_focus, out_of_focus, 0))
    out = whole.copy()
    out.paste(Image.fromarray(np.clip(old * (1 - m) + new * m + .5, 0, 255).astype(np.uint8)), (l, t))
    return out
