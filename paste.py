"""Puts somebody who was painted into a part of a picture back into the whole picture, and leaves everything else as it was."""
import math

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd


def picture(t):
    return Image.fromarray(np.clip(t[0, ..., :3].cpu().numpy() * 255 + .5, 0, 255).astype(np.uint8))


def tensor(im):
    import torch
    return torch.from_numpy(np.asarray(im.convert("RGB"), dtype=np.float32) / 255)[None]


def frames(t):
    return np.clip(t[..., :3].cpu().numpy() * 255 + .5, 0, 255).astype(np.uint8)


def clip(a):
    import torch
    return torch.from_numpy(a.astype(np.float32) / 255)


def over(im, figure, around):
    """A figure on nothing, laid over the picture. around is what LoadImage makes of the transparent part: 1 where there is nothing."""
    seen = Image.fromarray(np.clip((1 - around[0].cpu().numpy()) * 255, 0, 255).astype(np.uint8)).resize(im.size)
    return Image.composite(figure.resize(im.size), im, seen)


def _small(im, n, soft):
    return nd.gaussian_filter(np.asarray(im.convert("L").resize((n, n), Image.BILINEAR), dtype=np.float32), soft)


def _move(im, s, dx, dy, how=Image.BICUBIC):
    W, H = im.size
    return im.transform((W, H), Image.AFFINE, (1 / s, 0, W / 2 * (1 - 1 / s) - dx / s, 0, 1 / s, H / 2 * (1 - 1 / s) - dy / s), how)


def aligned(was, now):
    """Models zoom and shift a picture a little when they paint it. Finds by how much, and undoes it."""
    W, H = now.size
    s0, x0, y0 = 1, 0, 0
    # Roughly in a small picture, then closely in bigger ones. A difference counts up to a limit, so the new people do not pull the picture away
    for n, scales, r in ((96, np.arange(.88, 1.121, .01), 7), (256, np.arange(-.01, .0101, .0025), 3), (512, np.arange(-.0025, .0026, .00125), 2)):
        a, best = _small(was, n, 1), (1e9, s0, x0, y0)
        a, e = a[r + 4:-r - 4, r + 4:-r - 4], 4
        for s in scales:
            s = s if n == 96 else s0 + s
            b = _small(_move(now, s, x0, y0, Image.BILINEAR), n, 1)
            b = b + np.median(a - b[r + 4:-r - 4, r + 4:-r - 4])
            for y in range(-r, r + 1):
                for x in range(-r, r + 1):
                    d = np.abs(a - b[r + 4 - y:n - r - e - y, r + 4 - x:n - r - e - x])
                    v = float(np.minimum(d, 12).mean()) + .3 * abs(s - 1) + .004 * math.hypot(x, y) / n
                    if v < best[0]:
                        best = (v, s, x0 + x * W / n, y0 + y * H / n)
        _, s0, x0, y0 = best
    # beyond the edge of what was painted, the old picture stays
    there = Image.new("L", (W, H))
    there.paste(255, (3, 3, W - 3, H - 3))
    return Image.composite(_move(now, s0, x0, y0), was, _move(there, s0, x0, y0, Image.NEAREST))


def changed(was, now, box):
    """Where somebody was painted, 0..1. box: about where they should be, as parts of the picture. Changes far from it are not taken."""
    W, H = was.size
    u = math.sqrt(W * H) / 1024
    a, b = (np.asarray(i, dtype=np.float32) for i in (was, now))
    x0, y0, x1, y1 = (v * s for v, s in zip(box, (W, H, W, H)))
    yy, xx = np.mgrid[:H, :W]
    out = np.maximum(np.maximum(x0 - xx, xx - x1), np.maximum(y0 - yy, yy - y1)) / u  # how far outside the box
    far = out > 0 if (out > 0).mean() > .1 else np.ones((H, W), bool)
    b = b - np.median((b - a)[far], 0)
    # an edge that moved by some pixels is not a change: compare with the closest colour near by
    k = 2 * round(5 * u) + 1
    lo, hi = (np.stack([f(nd.gaussian_filter(a[..., c], u), k) for c in range(3)], 2) for f in (nd.minimum_filter, nd.maximum_filter))
    c = np.stack([nd.gaussian_filter(b[..., c], u) for c in range(3)], 2)
    new = np.maximum(np.maximum(lo - c, c - hi), 0).max(2)
    plain = np.linalg.norm(b - a, axis=2)
    d = nd.gaussian_filter(np.maximum(new * 1.7, np.minimum(plain, new * 4)), 4 * u)
    m = d > np.clip(np.percentile(d[far], 90), 9, 26)
    m &= out < 40
    m = nd.binary_opening(m, iterations=max(1, round(3 * u)))
    g = max(1, round(18 * u))
    m = nd.binary_fill_holes(nd.binary_closing(np.pad(m, 2 * g), iterations=g)[2 * g:-2 * g, 2 * g:-2 * g])
    lab, n = nd.label(m)
    size = np.bincount(lab.ravel(), minlength=n + 1)
    size[0] = 0
    if not n or size.max() < (40 * u) ** 2:
        return np.zeros((H, W), np.float32)
    # somebody, and what was painted with them close by
    main = nd.distance_transform_edt(lab != size.argmax())
    keep = [i for i in range(1, n + 1) if size[i] > (30 * u) ** 2 and (size[i] > size.max() * .25 or main[lab == i].min() < 70 * u)]
    m = nd.binary_dilation(np.isin(lab, keep), iterations=max(1, round(10 * u)))
    return np.clip(nd.gaussian_filter(m.astype(np.float32), 5 * u) * 1.15, 0, 1)


def left_over(whole, painted, part, figure, around):
    """How much of the posed figure still stands in the painted part, 0..1: models sometimes paint the person beside it and leave it there.
    figure, around: what was laid over the part before it was painted."""
    was = whole.crop(part).resize(painted.size, Image.LANCZOS)
    a, b = (np.stack([nd.gaussian_filter(np.asarray(i, dtype=np.float64)[..., c], math.sqrt(painted.width * painted.height) / 1024) for c in range(3)], 2)
            for i in (over(was, figure, around), aligned(was, painted)))
    H, W = a.shape[:2]
    u = math.sqrt(W * H) / 1024
    there = np.asarray(Image.fromarray(np.clip((1 - around[0].cpu().numpy()) * 255, 0, 255).astype(np.uint8)).resize((W, H))) > 127
    # it gets a little darker or paler, and may stand some pixels off: the closest colour of the figure near by counts
    k = 2 * round(6 * u) + 1
    lo, hi = (np.stack([f(np.where(there, a[..., c], e), k) for c in range(3)], 2) for f, e in ((nd.minimum_filter, 999), (nd.maximum_filter, -999)))
    d = np.maximum(np.maximum(lo - b, b - hi), 0).max(2)
    # it is quite flat, which clothes and skin are not
    r = 2 * round(3 * u) + 1
    rough = np.max([nd.maximum_filter(b[..., c], r) - nd.minimum_filter(b[..., c], r) for c in range(3)], 0)
    return float(nd.binary_opening((d < 27) & there & (rough < 5), iterations=max(1, round(4 * u))).sum() / max(1, there.sum()))


def paste(whole, painted, part, box):
    """whole: the picture. painted: its part (left, top, right, bottom in pixels) with somebody in it."""
    l, t, r, b = part
    was = whole.crop(part).resize(painted.size, Image.LANCZOS)
    now = aligned(was, painted)
    a, p = (np.asarray(i, dtype=np.float32) for i in (was, now))
    m = changed(was, now, box)
    tone = np.median((a - p)[m < .01], 0) if (m < .01).any() else 0
    size = (r - l, b - t)
    new = Image.fromarray(np.clip(p + tone, 0, 255).astype(np.uint8)).resize(size, Image.LANCZOS)
    out = whole.copy()
    out.paste(new, (l, t), Image.fromarray((m * 255).astype(np.uint8)).resize(size, Image.BILINEAR))
    return out


def shade(was, now, people):
    """How much darker the place became around people, 0..1: their shadows. Only soft darkening counts, so nothing of the place moves or changes colour.
    people: where they were painted, 0..1."""
    H, W = people.shape
    u = math.sqrt(W * H) / 1024
    free = (people < .02).astype(np.float32)
    a, b = (np.asarray(i.convert("L"), dtype=np.float32) + 8 for i in (was, now))
    soft = lambda x, r: nd.gaussian_filter(x * free, r * u) / np.maximum(nd.gaussian_filter(free, r * u), 1e-3)
    dark = np.where(nd.gaussian_filter(free, 5 * u) > .01, soft(b, 5) / np.maximum(soft(a, 5), 1), 1)
    far = nd.distance_transform_edt(people < .5) if (people >= .5).any() else np.full((H, W), 1e9)
    away = far > 220 * u
    dark = dark / (np.median(dark[away]) if away.mean() > .05 else 1)
    dark = np.clip(1 - np.maximum(.97 - dark, 0) * 1.03, .4, 1)
    return 1 - (1 - dark) * np.clip(1.5 - far / (140 * u), 0, 1)


def settle(place, painted, boxes):
    """People from a picture that was painted anew as a whole, with their shadows, in the place as it was. boxes: about where each of them is, 0..1."""
    now = aligned(place, painted.resize(place.size, Image.LANCZOS))
    m = np.max([changed(place, now, b) for b in boxes], 0)
    a, p = (np.asarray(i, dtype=np.float32) for i in (place, now))
    tone = np.median((a - p)[m < .01], 0) if (m < .01).any() else 0
    out = a * shade(place, now, m)[..., None] * (1 - m[..., None]) + np.clip(p + tone, 0, 255) * m[..., None]
    return Image.fromarray(np.clip(out + .5, 0, 255).astype(np.uint8))
