"""Small faces in a clip: where every head is in every frame, the square around it that is painted again, and putting the new face back."""
import math

import numpy as np
from PIL import Image
from scipy import ndimage as nd

try:
    from . import faces
except ImportError:
    import faces

STEP = 3  # the pose model looks at every third frame
SMALL, ENOUGH = 130, 170  # heads up to the first height, in pixels, are painted again, from the second on they are left alone, and between them it fades
SIDE = 640  # of the square H3 paints


def shots(small):
    """The first frame of every shot. small: the clip as tiny grey pictures."""
    d = np.abs(np.diff(np.asarray(small, dtype=np.float32), axis=0)).mean((1, 2))
    return [0, *(int(k) + 1 for k in np.nonzero(d > max(18, 6 * np.median(d)))[0])] if len(d) else [0]


def moments(small, count):
    """Frames in which the people are named: at least one in every shot, the others spread over the clip. Gives them with the shots."""
    starts, n = shots(small), len(small)
    ends = [*starts[1:], n]
    at = []
    for s, e in zip(starts, ends):
        k = max(1, round(count * (e - s) / n))
        at += [(s + e - 1) // 2] if k == 1 else [round(s + i * (e - 1 - s) / (k - 1)) for i in range(k)]
    while len(at) > count:  # many short shots: the ones closest to another go first
        at.pop(1 + min(range(len(at) - 1), key=lambda i: at[i + 1] - at[i]) if len(at) > 1 else 0)
    at += [at[-1]] * (count - len(at))
    return {"at": at, "shots": starts, "n": n}


def _shot(k, starts):
    return sum(s <= k for s in starts)


def boxes(seen, answers, names):
    """For every frame the pose model looks at: a box for each name, straight between the moments in which it was seen.
    answers: what the vision model found in each of those moments, as [{t, n, b}] with b in 0..1."""
    out = []
    for k in range(0, seen["n"], STEP):
        now, here = {}, [i for i, a in enumerate(seen["at"]) if _shot(a, seen["shots"]) == _shot(k, seen["shots"])]
        for name in names:
            know = {seen["at"][i]: b for i in here if (b := faces.named(name, answers[i])) is not None}
            if not here or min((seen["at"][i] for i in here), key=lambda a: abs(a - k)) not in know:
                continue
            xs = sorted(know)
            now[name] = [float(np.interp(k, xs, [know[x][j] for x in xs])) for j in range(4)]
        out.append(now)
    return out


def follow(name, found, people, seen, width, height):
    """The way of one head through the clip: for each frame [left, top, side, x, y, height of the head, how much of the new face is used]. None when there is nothing to paint."""
    n, W, H = seen["n"], width, height
    at, rows, use = list(range(0, n, STEP)), [], []
    for now, there in zip(found, people):
        p = faces.find(name, [{"t": "Character", "n": m, "b": b} for m, b in now.items()], there, W, H)
        spot = faces.where(p) if p else None
        ok = spot and spot[2] >= 8 and 0 < spot[0] < W and 0 < spot[1] < H
        rows.append(spot[:3] if ok else None)
        use.append(float(np.clip((ENOUGH - spot[2]) / (ENOUGH - SMALL), 0, 1)) if ok and spot[3] <= .55 else 0.)
    out = np.zeros((n, 7))
    for s, e in zip(seen["shots"], [*seen["shots"][1:], n]):
        mine = [i for i, k in enumerate(at) if s <= k < e]
        know = [i for i in mine if rows[i]]
        if not know:
            out[s:e] = [0, 0, 64, 0, 0, 0, 0]
            continue
        xs, v, all_of = [at[i] for i in know], np.array([rows[i] for i in know], dtype=float), np.arange(s, e)
        v = nd.median_filter(v, (3, 1), mode="nearest")
        way = np.stack([np.interp(all_of, xs, v[:, j]) for j in range(3)], 1)
        way = np.stack([nd.gaussian_filter1d(way[:, j], (1.5, 1.5, 6)[j], mode="nearest") for j in range(3)], 1)
        w = nd.gaussian_filter1d(np.interp(all_of, [at[i] for i in mine], [use[i] for i in mine]), 1.5, mode="nearest")
        side = np.clip(np.round(3 * way[:, 2]), 64, min(W, H))
        out[s:e] = np.stack([np.clip(np.round(way[:, 0] - side / 2), 0, W - side), np.clip(np.round(way[:, 1] - side / 2), 0, H - side), side, *way.T, w], 1)
    return [[round(float(v), 2) for v in r] for r in out] if (out[:, 6] > .5).sum() >= 8 else None


def cut(get, way):
    """The squares around the head, as one clip. get(k, left, top, side) gives a part of frame k as uint8."""
    return np.stack([np.asarray(Image.fromarray(get(k, int(l), int(t), int(s))).resize((SIDE, SIDE), Image.BICUBIC)) for k, (l, t, s, *_) in enumerate(way)])


def back(get, painted, way, size):
    """The new heads go back into the clip, in the light of the old frames, and as soft as the focus of the camera leaves this person.
    get: as in cut. size: width and height of the clip. Gives {frame number: the finished square}."""
    todo = [k for k in range(min(len(painted), len(way))) if way[k][6] > .02]
    old, new, masks, light, soft = {}, {}, {}, {}, {}
    for k in todo:
        l, t, s, x, y, tall, _ = way[k]
        l, t, s = int(l), int(t), int(s)
        was = Image.fromarray(get(k, l, t, s))
        now = Image.fromarray(painted[k]).resize((s, s), Image.LANCZOS)
        mask, around, body = faces.masks(s, x - l, y - t, tall)
        old[k], new[k], masks[k] = np.asarray(was, dtype=np.float32), np.asarray(now, dtype=np.float32), mask
        light[k] = np.clip(np.median((old[k] - new[k])[around], 0), -25, 25) if around.any() else np.zeros(3)
        if not soft or k - max(soft) >= 6:
            soft[k] = faces.softness(was, now, body) if body.sum() > 60 else 0
    if not todo:
        return {}
    # light and focus change slowly; a value for each frame alone would flicker
    shade = nd.gaussian_filter1d(np.array([light[k] for k in todo]), 4, axis=0, mode="nearest")
    blur = np.interp(todo, list(soft), nd.median_filter(np.array(list(soft.values()), dtype=float), 7, mode="nearest"))
    limit, out = faces.SOFT * math.sqrt(size[0] * size[1] / (1376 * 736)), {}
    for k, add, b in zip(todo, shade, blur):
        face = nd.gaussian_filter(new[k], (b, b, 0)) if b > limit else new[k]
        m = masks[k] * way[k][6]
        out[k] = np.clip(old[k] * (1 - m) + (face + add) * m + .5, 0, 255).astype(np.uint8)
    return out
