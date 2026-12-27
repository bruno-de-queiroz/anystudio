"""Where the props of a scenario stand: their measured shapes are laid onto the surface of its photo, until they cover what the photo shows of them, as near as it is there."""
import math
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.optimize import minimize

from . import inside

WIDE, HIGH = 256, 144
STRAIGHT = 45  # degrees. Two corners together show more of a thing
OFF = .3  # metres. What is farther off than this is simply wrong
CHANGED = 34  # how much the photo differs from the one without its props where one is
LIES = .05  # metres above the floor. What is lower is the floor with a shadow on it, or a thin leg before it
AROUND = .08  # of the height of the picture that a thing can be larger than its box
OUTSIDE = .4  # how much that counts, which can also be something else
FAR = 8, 3  # spots. What is farther out than this is simply out: first to find the place, then to hit it
TURNS = -20, 0, 20
SIZES = .75, .95, 1.2
NEARER = -.4, 0, .4, .8, 1.3  # metres behind the middle of what is seen of it
BEST = 6  # starts that are followed
NEAR = .4  # how much its distance counts, beside its outline
LIKELY = .15, 60  # how much another size and another turn than expected count
WALL = .2  # what a metre through a wall counts
FOOT = 5, .025  # what it counts when its lower end is elsewhere than in its box, and up to where that is only a rough box


def rays(v):
    s = max(HIGH / 20.25, WIDE / 36) * math.exp(v[5])
    x, y = np.meshgrid((np.arange(WIDE) + .5 - WIDE / 2) / s, (HIGH / 2 - np.arange(HIGH) - .5) / s)
    right, up, ahead = inside.facing(v[3], v[4])
    return ahead + x[..., None] * right + y[..., None] * up


def into(p, box):
    """Points or directions as the box of the room has them, which may be turned."""
    s, c = math.sin(math.radians(box.get("a") or 0)), math.cos(math.radians(box.get("a") or 0))
    return np.stack([p[..., 0] * c - p[..., 2] * s, p[..., 1], p[..., 0] * s + p[..., 2] * c], -1)


def changed(photo, empty):
    """Where the photo shows something that is not in the picture without its props."""
    a, b = (np.asarray(im.convert("RGB").resize((WIDE, HIGH), Image.LANCZOS)).astype(np.float32) for im in (photo, empty))
    return np.abs(a - b).max(-1) > CHANGED


def seen(surface, v):
    """How far everything in the photo is."""
    points, there = surface
    far = np.where(there, (points - v[:3]) @ inside.facing(v[3], v[4])[2], np.inf)
    return inside.rows(inside.rows(far, HIGH).T, WIDE).T


def sides_of(shape, surface, look):
    """The points of each side of a thing, 1 high, and from where it is seen."""
    points, there = surface
    there = there & (np.asarray(look.resize(there.shape[::-1], Image.BOX))[..., 3] > 127)
    n = len(points) // (max(s["row"] for s in shape["sides"]) + 1)
    out = []
    for s in shape["sides"]:
        rows = slice(s["row"] * n, (s["row"] + 1) * n)
        eye = np.array(s["eye"]) / np.linalg.norm(s["eye"])
        out.append((eye, STRAIGHT * bool(s.get("straight")), points[rows][there[rows]] * (-1 if s.get("mirrored") else 1, 1, 1)))
    return out


def facing_side(sides, place, up, v):
    """The points of the side that shows best what is seen from the camera, which is the one that the app draws."""
    x, z, turn, tall = place
    s, c = math.sin(math.radians(turn)), math.cos(math.radians(turn))
    a, b, d = v[0] - x, v[1] - up, v[2] - z
    to = np.array([a * c - d * s, b - tall / 2, a * s + d * c])
    return min(sides, key=lambda side: math.degrees(math.acos(min(1, side[0] @ to / np.linalg.norm(to)))) + side[1])[2]


def stood(points, place, up=0):
    x, z, turn, tall = place
    s, c = math.sin(math.radians(turn)), math.cos(math.radians(turn))
    return np.stack([x + tall * (points[:, 0] * c + points[:, 2] * s), up + tall * points[:, 1], z + tall * (points[:, 2] * c - points[:, 0] * s)], -1)


def covered(points, v):
    """How far a thing is in each spot of the picture that it covers."""
    x, y, far = inside.project(points, v, WIDE, HIGH)
    on = (far > .2) & (x >= 0) & (y >= 0) & (x < WIDE) & (y < HIGH)
    near = np.full(WIDE * HIGH, 99.)
    np.minimum.at(near, y[on].astype(int) * WIDE + x[on].astype(int), far[on])
    near = nd.grey_opening(near.reshape(HIGH, WIDE), 3)
    return np.where(near < 99, near, np.inf)


def through(shape, place, box):
    """How far a thing goes through a wall."""
    corners = np.array([(i * shape["wide"] / 2, 0, j * shape["deep"] / 2) for i in (-1, 1) for j in (-1, 1)])
    p = into(stood(corners, place), box)[:, [0, 2]]
    low, high = np.array([box["x"], box["z"]]).T / 100
    return max(0, (low - p).max(), (p - high).max())


def beside(spot):
    """How far each spot of the picture is outside of a box."""
    x, y = np.meshgrid((np.arange(WIDE) + .5) / WIDE, (np.arange(HIGH) + .5) / HIGH)
    out = lambda at, low, size: np.maximum(0, np.maximum(low - at, at - low - size))
    return np.hypot(out(x, spot[0], spot[2]) * WIDE / HIGH, out(y, spot[1], spot[3]))


def fitted(shape, sides, spot, turn, tall, up, others, far, things, low, v, box):
    """x and z of the middle of a thing, which way it is turned and how tall it is, or how long when it lies flat. spot: its box in the photo, 0 to 1. up: above the floor."""
    if shape.get("flat"):
        things, low = low, things
    out = beside(spot)
    theirs = things & (np.min([beside(o) for o in others], 0) < np.maximum(out, 1e-6)) if others else np.zeros_like(things)
    own = things & (out < AROUND) & ~theirs
    if not own.any():
        return None

    counts = np.where(out > 0, OUTSIDE, 1)[own]
    beyond = nd.distance_transform_edt(~own) * ~(low | theirs)

    def cost(place, most=FAR[0]):
        if not .4 < place[3] / tall < 2.2:
            return 9
        there = stood(facing_side(sides, place, up, v), place, up)
        near = covered(there, v)
        on = np.isfinite(near)
        foot = (np.flatnonzero(on.any(1))[-1] + 1) / HIGH if on.any() else 0
        off = np.where(on, near, 0) - far
        both = on & own
        missed = (np.minimum(nd.distance_transform_edt(~on)[own] / most, 1) @ counts) if on.any() else counts.sum()
        out = missed + np.minimum(beyond[on] / most, 1).sum() + NEAR * (np.minimum(np.abs(off[both]), OFF) / OFF).sum()
        return out / counts.sum() + LIKELY[0] * abs(math.log(place[3] / tall)) + ((place[2] - turn) / LIKELY[1]) ** 2 + WALL * through(shape, place, box) + FOOT[0] * max(0, abs(foot - spot[1] - spot[3]) - FOOT[1])

    middle = np.median(points_of(far, v)[own], 0)[[0, 2]]
    foot = rays(v)[min(HIGH - 1, int((spot[1] + spot[3]) * HIGH)), min(WIDE - 1, int((spot[0] + spot[2] / 2) * WIDE))]
    ground = v[[0, 2]] + foot[[0, 2]] * (up - v[1]) / min(foot[1], -.01)
    away = (middle - v[[0, 2]]) / np.linalg.norm(middle - v[[0, 2]])
    if shape.get("flat"):
        middle = ground = np.mean(np.percentile(points_of(far, v)[own], (2, 98), 0), 0)[[0, 2]]
        tall = np.ptp(np.percentile(points_of(far, v)[own][:, 0], (2, 98))) / shape["wide"]
    starts = [min((np.array([*at + away * by, turn + more, tall * size]) for more in TURNS for size in SIZES), key=cost) for at in (middle, ground) for by in NEARER]
    starts = sorted(starts, key=cost)[:BEST]
    follow = lambda start, steps, tries, sure, most: minimize(cost, start, (most,), "Nelder-Mead", options={"initial_simplex": inside.simplex(start, np.array(steps)), "maxfev": tries, "xatol": sure, "fatol": sure / 5})
    near = sorted((follow(start, (.3, .3, 12, -.12 * tall), 140, .01, FAR[0]) for start in starts), key=lambda t: t.fun)[:2]
    return min((follow(t.x, (.12, .12, 6, .05 * tall), 220, .003, FAR[1]) for t in near), key=lambda t: t.fun)


def points_of(far, v):
    return v[:3] + far[..., None] * rays(v)


def places(surface, photo, emptied, cam, box, props):
    """props: {id: (shape, its surface, its look, its box in the photo, turn, height, how far above the floor)}"""
    v = inside.opened(cam)[0]
    far = seen(surface, v)
    there = changed(photo, emptied) & np.isfinite(far)
    high = points_of(np.where(np.isfinite(far), far, 0), v)[..., 1] > LIES
    with ThreadPoolExecutor() as pool:
        found = {k: pool.submit(fitted, shape, sides_of(shape, own, look), spot, turn, tall, up, [o[3] for n, o in props.items() if n != k], far, there & high, there & ~high, v, box) for k, (shape, own, look, spot, turn, tall, up) in props.items()}
        found = {k: f.result() for k, f in found.items()}
    return {k: {"x": round(float(f.x[0]), 3), "z": round(float(f.x[1]), 3), "t": round(f.x[2]) % 360, "h": round(float(f.x[3]), 3), "off": round(float(f.fun), 3)} for k, f in found.items() if f is not None}
