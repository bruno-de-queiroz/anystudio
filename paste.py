"""Pictures as PIL images and back, and putting a repainted part where it was: models zoom and shift a picture a little."""
import math

import numpy as np
from PIL import Image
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
