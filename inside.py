"""Where the camera of a picture stands in a place whose 3D shape is known: first the shapes are laid over each other, then the pictures."""
import math

import numpy as np
from PIL import Image, ImageFilter
from scipy.optimize import minimize

from . import look

FITS = .65  # pictures of the place come to .8 and more, others stay below .5
WIDE = 256


def surface(image):
    """The PNG of look.shape as points in metres, and where there are any."""
    a = np.asarray(image.convert("RGB")).astype(np.int32)
    w = a.shape[1] // 3
    v = ((a[..., 0] << 8) + a[..., 1] - 32768) / 1000
    return np.stack([v[:, k * w:(k + 1) * w] for k in range(3)], -1), a[:, :w, 2] > 127


def facing(yaw, pitch):
    """Right, up and forward of a camera."""
    f = np.array([-math.cos(pitch) * math.sin(yaw), -math.sin(pitch), -math.cos(pitch) * math.cos(yaw)])
    r = np.array([-f[2], 0, f[0]]) / math.hypot(f[0], f[2])
    return np.stack([r, np.cross(r, f), f])


def opened(cam):
    """The app's camera as eye, yaw, pitch and the logarithm of the lens, and how far away it looks."""
    y, p = math.radians(cam["yaw"]), math.radians(cam["pitch"])
    out = cam["dist"] * np.array([math.cos(p) * math.sin(y), .75 * math.sin(p), math.cos(p) * math.cos(y)])
    eye = out + [cam.get("tx") or 0, cam.get("ty", .95), cam.get("tz") or 0]
    return np.array([*eye, y, math.asin(out[1] / np.linalg.norm(out)), math.log(cam["lens"])]), float(np.linalg.norm(out))


def set_down(points, cam):
    """The point map of a picture whose camera is known, as large as its height above the floor says, and (base, ground) as from look.camera."""
    v, _ = opened(cam)
    base = (facing(v[3], v[4]) * [[1], [1], [-1]]).T
    floor = look.floor_height(points, base[1])
    size = v[1] / -floor if floor else 1.
    return points * (size if .2 < size < 5 else 1.), (base, -v[:3] @ base)


def closed(v, far):
    """The other way round."""
    out = -facing(v[3], v[4])[2] * far
    target = v[:3] - out
    pitch = math.atan2(out[1] / .75, math.hypot(out[0], out[2]))
    return {"yaw": round(math.degrees(v[3]), 1) % 360, "pitch": round(math.degrees(pitch), 1), "dist": round(math.hypot(out[0], out[2]) / math.cos(pitch), 2),
            "lens": round(max(8, min(300, math.exp(v[5]))), 1), "ty": round(float(target[1]), 2), "tx": round(float(target[0]), 3), "tz": round(float(target[2]), 3)}


def project(points, v, w, h):
    q = (points - v[:3]) @ facing(v[3], v[4]).T
    s, z = max(h / 20.25, w / 36) * math.exp(v[5]), np.maximum(q[..., 2], 1e-3)
    return w / 2 + q[..., 0] * s / z, h / 2 - q[..., 1] * s / z, q[..., 2]


def small(image, blur):
    image = image.convert("RGB")
    return np.asarray(image.resize((WIDE, round(WIDE * image.height / image.width)), Image.LANCZOS).filter(ImageFilter.GaussianBlur(blur))).astype(np.float32)


def rows(a, h):
    return a[(np.arange(h) * a.shape[0] / h).astype(int)]


def at(a, x, y):
    return a[np.clip(y.astype(int), 0, a.shape[0] - 1), np.clip(x.astype(int), 0, a.shape[1] - 1)]


def between(a, x, y):
    i, j = x.astype(int), y.astype(int)
    u, v = (x - i)[:, None], (y - j)[:, None]
    return (a[j, i] * (1 - u) + a[j, i + 1] * u) * (1 - v) + (a[j + 1, i] * (1 - u) + a[j + 1, i + 1] * u) * v


def simplex(start, sizes):
    return start + np.vstack([np.zeros(len(sizes)), np.diag(sizes)])


def by_shape(seen, picture, room, photo, photo_cam):
    """The three best ways to lay what is seen in the picture into the room: turn, x, z, size."""
    points, ok = seen
    walls, there = room
    h, w = ok.shape
    ys, xs = np.mgrid[2:h - 2:7, 3:w - 3:9]
    ok = ok[ys, xs]
    points, own = points[ys, xs][ok], rows(small(picture, 1.5), h)
    own = at(own - own.mean((0, 1)), xs[ok] * WIDE / w, ys[ok])
    h, w = there.shape
    colours = rows(small(photo, 1.5), h)
    colours = colours - colours.mean((0, 1))
    depth = np.where(there, (walls - photo_cam[:3]) @ facing(photo_cam[3], photo_cam[4])[2], 1e3)

    def score(ways):
        turn, size = ways[:, :1], ways[:, 3:]
        c, s = np.cos(turn), np.sin(turn)
        X, Y, Z = points.T
        moved = np.stack([(X * c + Z * s) * size + ways[:, 1:2], Y * size, (Z * c - X * s) * size + ways[:, 2:3]], -1)
        x, y, z = project(moved, photo_cam, w, h)
        inside = (z > .3) & (x >= 0) & (x < w) & (y >= 0) & (y < h)
        near = np.exp(-((at(depth, x, y) - z) / (.08 * z + .1)) ** 2)
        same = np.exp(-(np.abs(at(colours, x * WIDE / w, y) - own).mean(-1) / 28) ** 2)
        usual = np.exp(-(np.maximum(0, np.abs(np.log(np.maximum(size[:, 0], 1e-3))) - .35) / .1) ** 2)
        return (inside * near * (.25 + .75 * same)).mean(1) * usual

    steps = np.arange(-5, 5.1, .5)
    ways = np.stack(np.meshgrid(np.radians(np.arange(0, 360, 8)), steps, steps, (.85, 1.1), indexing="ij"), -1).reshape(-1, 4)
    first = np.concatenate([score(ways[i:i + 400]) for i in range(0, len(ways), 400)])
    found = [minimize(lambda v: -score(v[None])[0], ways[k], method="Nelder-Mead", options={"initial_simplex": simplex(ways[k], [.12, .3, .3, .1]), "maxiter": 120})
             for k in np.argsort(-first)[:40]]
    best = []
    for way in (r.x for r in sorted(found, key=lambda r: r.fun)):
        if all(abs(math.remainder(way[0] - o[0], 2 * math.pi)) > .15 or math.dist(way[1:3], o[1:3]) > .6 for o in best):
            best.append(way)
    return best[:3]


def by_picture(v, picture, room, photo):
    """Moves the camera until the room, seen from it, looks like the picture. Returns how well it fits, from 0 to 1, and the camera."""
    walls, there = room
    ys, xs = np.mgrid[1:there.shape[0] - 1:2, 1:there.shape[1] - 1:2]
    ok = there[ys, xs]
    points = walls[ys, xs][ok]
    fit = 0
    for blur in (5, 2.5, 1.2):
        own, colours = small(picture, blur), rows(small(photo, blur * .7), there.shape[0])
        colours = at(colours, xs[ok] * WIDE / there.shape[1], ys[ok])
        h, across = own.shape[0], WIDE // 4 + 1

        def cost(v):
            x, y, z = project(points, v, WIDE, h)
            inside = (z > .3) & (x > 1) & (x < WIDE - 2) & (y > 1) & (y < h - 2)
            if inside.sum() < 300:
                return 1.
            x, y, z = x[inside], y[inside], z[inside]
            cell = (y // 4).astype(int) * across + (x // 4).astype(int)
            nearest = np.full((h // 4 + 1) * across, np.inf)
            np.minimum.at(nearest, cell, z)
            seen = z < nearest[cell] * 1.08 + .05  # the rest is behind something
            a, b = between(own, x[seen], y[seen]), colours[inside][seen]
            a, b = ((k - k.mean(0)) / (k.std() + 1e-6) for k in (a, b))
            return 1 - np.exp(-((a - b) ** 2).mean(1) / .5).mean() * min(1, 2 * np.isfinite(nearest).mean())

        for size in (1, .4):
            sizes = np.array([.3, .3, .3, .06, .06, .1]) * size * math.sqrt(blur / 5)
            r = minimize(cost, v, method="Nelder-Mead", options={"initial_simplex": simplex(v, sizes), "maxiter": 260})
            fit, v = 1 - r.fun, r.x
    return fit, v


def camera(shape, cam, picture, room_shape, room_cam, photo):
    """shape, cam: what look.py saw in the picture. room_shape, room_cam, photo: the place. Returns the camera of the picture in the place, or None when it is another place."""
    seen, room = surface(shape), surface(room_shape)
    v, far = opened(cam)
    best = (0, None, 1)
    for turn, x, z, size in by_shape(seen, picture, room, photo, opened(room_cam)[0]):
        c, s = math.cos(turn), math.sin(turn)
        start = np.array([(v[0] * c + v[2] * s) * size + x, v[1] * size, (v[2] * c - v[0] * s) * size + z, v[3] + turn, v[4], v[5]])
        fit, found = by_picture(start, picture, room, photo)
        best = max(best, (fit, found, size), key=lambda b: b[0])
        if fit > .75:
            break
    return closed(best[1], far * best[2]) if best[0] > FITS else None
