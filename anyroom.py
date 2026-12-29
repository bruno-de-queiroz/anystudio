"""A room with any number of walls as flat pictures of its sides, like sides.py does it for a box. Each side is cut straight out of the pictures where the corners say that it is.
A wall is one flat print: of what stands at it only the front is there, seen straight from ahead.
The walls lie in one row as they follow each other, the ceiling above them and the floor below, both in the shape of the room."""
import math
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

from . import corners, sides

DETAIL = 70  # pixels for a metre on the sheet
LARGE = 3.2e6  # pixels of the whole sheet at most
LINES = 5  # how far the lines between tiles are from their colour
INK = .76  # of the way from the colour of the paper to a side is where the side begins
FOOT = 2  # pixels under a wall that are painted as a line of the floor
LATE = 9  # pixels that a side is painted smaller at most
FINE = 130  # pixels for a metre of a side while it is cut out
BLUNT = 25  # pixels of a picture for a metre of a side: less is smeared
ENOUGH = 1.2  # square metres: less of a side is not worth another picture
EDGE = .12  # metres beside the edge of a wall in front that still show that wall
EAVES = .25  # metres that the upper part of a wall stands out over its foot at most: it hides the ceiling
OUT = .7  # metres that a cabinet stands out of its wall at most
LOW = .12  # metres above the floor or under the ceiling: what is further away stands there
TALL = .6  # metres under the ceiling: a cabinet that ends there hides it
CORNER = .1  # metres at the ends of a wall that go on like the rest of it: a corner is found no better than that
REACH = .5  # metres that the end of a wall is seen beside its place at most
FACES = .75  # how much a surface looks the way of its wall
LEVEL = .06  # metres that the front of a cabinet is uneven
CELL = .03  # metres of a wall that are looked at together
CLEAR = .3  # how sharp a picture shows a front at least
STANDS = .2  # metres that a cabinet stands out of its wall at least
PIECE = .12  # square metres of the smallest front
AROUND = .06  # metres around such a thing that still show it
NICHE = .5  # of the height of a wall: the side of a niche that is as high is not on the wall
ALIKE = .35, .1  # how alike two pictures of a wall are that show the same of it, and how much more than where they lie
ASKEW = .3  # what is worth what a picture shows beside the plane of a wall
AS_GOOD = .85  # of the sharpest picture of a side
GAP = 91  # pixels of the widest gap in a wall that is closed
PARTLY = .3  # of a column of a wall is seen: it goes on like that up and down
TILE = .4, 1.6  # metres
SHY = .5  # metres from the walls that a ceiling still shows traces of their moulding
SLIVER = .2  # metres at the end of a wall: what is not wider there belongs to the next wall
MOST = .6  # of a wall is seen: the rest goes on like it, else it is plain
NEAR = .6  # metres beside what is seen of a wall that are taken to go on like it
RIM = .015  # of a picture: where it was straightened its rim is smeared
PLAIN = 30  # how far a wall is from its most common colour


def order(loop):
    """The walls as they lie on the sheet. It is cut open like a box: the wall to the left of the far one is the first."""
    n = len(loop)
    far = min(range(n), key=lambda k: loop[k][1] + loop[(k + 1) % n][1])
    return [(far - 1 + k) % n for k in range(n)]


def places(loop, height):
    """Where each side lies on the sheet, in pixels, and how large the sheet is."""
    wide, deep = np.ptp(loop, 0).tolist()
    long = [w[2] for w in corners.walls(loop)]
    at, x, high = {}, sides.GAP, 2 * sides.GAP + deep
    for n in order(loop):
        at[n] = x, high, long[n], height
        x += long[n] + sides.GAP
    over = max(min(at[order(loop)[1]][0], x - sides.GAP - wide), sides.GAP)
    at |= {"ceiling": (over, sides.GAP, wide, deep), "floor": (over, high + height + sides.GAP, wide, deep)}
    whole, tall = max(x, over + wide + sides.GAP), high + height + deep + 2 * sides.GAP
    detail = min(DETAIL, (LARGE / whole / tall) ** .5)
    width = round(whole * detail / 32) * 32
    k = width / whole
    return {side: tuple(round(v * k) for v in (x, y, x + w, y + h)) for side, (x, y, w, h) in at.items()}, (width, round(tall * k / 32) * 32)


def inside(loop, side, width, height):
    """What of the ceiling or the floor is in the room. A wall is all there."""
    out = Image.new("1", (width, height), side not in ("floor", "ceiling"))
    if side in ("floor", "ceiling"):
        at = (loop - np.min(loop, 0)) / np.ptp(loop, 0)
        if side == "ceiling":
            at[:, 1] = 1 - at[:, 1]
        ImageDraw.Draw(out).polygon([tuple(p) for p in (at * [width, height]).tolist()], fill=1)
    return np.asarray(out)


def lined(flat, seen):
    """Whether beams or tiles are seen on the ceiling, and whether they cross each other."""
    grey, there = flat[::2, ::2].mean(-1), nd.binary_erosion(seen, iterations=round(.2 * FINE))[::2, ::2]
    if not there.any() or np.percentile(np.abs(grey - nd.median_filter(grey, 15))[there], 90) <= LINES:
        return ""
    across, down = (np.percentile(np.abs(nd.gaussian_filter(grey, 2, order=o))[there], 90) for o in ((0, 1), (1, 0)))
    return "grid" if .6 < across / down < 1.6 else "beams"


def _points(loop, height, side):
    """The points of a side, the way it looks, and what of it is in the room. A wall is seen from inside; the floor has the far wall on top, the ceiling has it at the bottom."""
    if side in ("floor", "ceiling"):
        low, high = np.min(loop, 0), np.max(loop, 0)
        w, h = np.round((high - low) * FINE).astype(int)
        x, z = np.meshgrid(low[0] + (np.arange(w) + .5) / FINE, low[1] + (np.arange(h) + .5) / FINE)
        under = side == "floor"
        return np.stack([x, np.full_like(x, 0 if under else height), z if under else z[::-1]], -1), np.array([0, 1. if under else -1., 0]), inside(loop, side, w, h)
    a, b, long, into = list(corners.walls(loop))[side]
    w, h = round(long * FINE), round(height * FINE)
    along, y = np.meshgrid((np.arange(w) + .5) / w, height * (1 - (np.arange(h) + .5) / h))
    p = a + (b - a) * along[..., None]
    return np.stack([p[..., 0], y, p[..., 1]], -1), np.array([into[0], 0, into[1]]), np.ones((h, w), bool)


def _open(p, eye, loop, side):
    """Where no other wall stands between the eye and the points. A camera may stand outside: it looks through the wall that it is behind."""
    free = np.ones(p.shape[:-1], bool)
    eye = eye[[0, 2]]
    way = p[..., [0, 2]] - eye
    for k, (a, b, long, into) in enumerate(corners.walls(loop)):
        if k == side or (eye - a) @ into <= 0:
            continue
        with np.errstate(all="ignore"):
            t = (a - eye) @ into / (way @ into)
            u = ((eye + way * t[..., None] - a) @ (b - a)) / long ** 2
        free &= ~((t > 0) & (t < .985) & (u > 0) & (u < 1))
    return free


def _depth(cam, points, loop, height):
    """How far away everything in a picture is, where the picture is measured. Its measure is bent a little until the bare walls, the floor and the ceiling are where the room has them."""
    eye, base, lens = corners.opened(cam)
    h, w = points.shape[:2]
    away = (points - eye) @ base[2]
    scale = max(h / 20.25, w / 36) * lens
    x, y = np.meshgrid((np.arange(w) + .5 - w / 2) / scale, (h / 2 - np.arange(h) - .5) / scale)
    way = np.stack([x, y, np.ones_like(x)], -1) @ base
    bare = np.full((h, w), np.inf)
    with np.errstate(all="ignore"):
        for level in (0, height):
            t = (level - eye[1]) / way[..., 1]
            bare = np.where((t > 0) & (t < bare), t, bare)
        for a, b, long, into in corners.walls(loop):
            if (eye[[0, 2]] - a) @ into > 0:
                t = (a - eye[[0, 2]]) @ into / (way[..., [0, 2]] @ into)
                u = (eye[[0, 2]] + way[..., [0, 2]] * t[..., None] - a) @ (b - a) / long ** 2
                bare = np.where((t > 0) & (u > 0) & (u < 1) & (t < bare), t, bare)
        off = np.log(bare / away)
    u, v = (np.linspace(-1, 1, n) for n in (w, h))
    u, v = np.meshgrid(u, v)
    terms = np.stack([np.ones_like(u), u, v, u * u, u * v, v * v], -1)
    known = np.isfinite(off)
    off = np.where(known, off, 0)
    fit = np.array([np.median(off[known]), 0, 0, 0, 0, 0])
    for _ in range(25):  # most of what is seen is the room itself
        trust = (known / (1 + ((off - terms @ fit) / .03) ** 2))[known]
        fit = np.linalg.lstsq(terms[known] * trust[:, None], off[known] * trust, rcond=None)[0]
    return np.where(np.isfinite(away), away * np.exp(terms @ fit), np.inf)


def _taken(views, depths, loop, height, side):
    """What of the floor or the ceiling is behind the front of a cabinet, as far as it stands out of its wall."""
    p, _, own = _points(loop, height, side)
    p, out = p[..., [0, 2]], np.zeros(own.shape, bool)
    things = []
    for (_, cam, points), depth in zip(views, depths):
        eye, base, _ = corners.opened(cam)
        some = eye + (points - eye) * (depth / ((points - eye) @ base[2]))[..., None]
        away = some[..., 1] if side == "floor" else height - some[..., 1]
        things.append(some[(away > LOW) & (away < (height - LOW if side == "floor" else TALL))][:, [0, 2]])
    things = np.concatenate(things)
    walls = list(corners.walls(loop))
    for k, (a, b, long, into) in enumerate(walls):
        near = ((things - a) @ into > LOW) & ((things - a) @ into < OUT)
        for j, (c, _, _, there) in enumerate(walls):
            if j != k:
                near &= np.abs((things - c) @ there) > LOW
        along, front = (things[near] - a) @ (b - a) / long, (things[near] - a) @ into
        steps = round(long / AROUND)
        stands = np.zeros(steps)
        for n in range(steps):
            some = front[(along / AROUND).astype(int) == n]
            if len(some) > 3:
                stands[n] = np.percentile(some, 95) + AROUND
        stands = nd.maximum_filter1d(stands, 3)
        u, d = (p - a) @ (b - a) / long, (p - a) @ into
        out |= (u >= 0) & (u < long) & (d < stands[np.clip(u / AROUND, 0, steps - 1).astype(int)])
    return out


def _sharp(photo, cam, p, face):
    """How many pixels of a picture there are for a metre at these points of a surface that looks this way."""
    eye, (h, w) = corners.opened(cam)[0], photo.shape[:2]
    return max(h / 20.25, w / 36) * cam["lens"] * ((eye - p) @ face) / np.linalg.norm(p - eye, axis=-1) ** 2


def _soft(photo, sharp):
    """A picture without what is finer than a side can show."""
    blur = max(0, .4 * float(np.median(sharp)) / FINE - .3)
    return nd.gaussian_filter(photo, (blur, blur, 0))


def _surface(cam, points, depth):
    """What is measured in a picture where the room has it, and the way it looks."""
    eye, base, _ = corners.opened(cam)
    with np.errstate(all="ignore"):
        p = eye + (points - eye) * (depth / ((points - eye) @ base[2]))[..., None]
        return p, corners.normals(p)


def _at(maps, x, y, z, w, h):
    """The values of measured maps at spots of their picture, nan beside it."""
    rows, columns = maps[0].shape[:2]
    there = (z > .1) & (x > RIM * w) & (y > RIM * w) & (x < w - RIM * w) & (y < h - RIM * w)
    at = np.where(there, y / h * rows, 0).astype(int), np.where(there, x / w * columns, 0).astype(int)
    return [np.where(there[..., None], m[at], np.nan) for m in maps]


def _step(share, places):
    """Where a row of shares goes from none to all, nothing when it does not."""
    known = np.isfinite(share)
    if known.sum() < 6:
        return None
    share, places = share[known], places[known]
    wrong = np.append(0, np.cumsum(share)) + np.append(np.cumsum((1 - share)[::-1])[::-1], 0)
    k = int(wrong.argmin())
    if k < 2 or k > len(share) - 2 or share[:k][-6:].mean() > .3 or share[k:][:6].mean() < .7:
        return None
    return (places[k - 1] + places[k]) / 2


def _placed(wall, look, u, y, height, out=0.):
    """The points of a wall as one picture has it. out: how far they stand in front of it."""
    a, b, long, into = wall
    (first, last, foot, top), plane = look
    along, up = first + (last - first) * u / long, foot + (top - foot) * y / height
    p = a + (b - a) / long * along[..., None] + into * (plane[0] + plane[1] * along / long + plane[2] * up / height + out)[..., None]
    return np.stack([p[..., 0], up, p[..., 1]], -1)


def _relief(photo, cam, surface, wall, look, u, y, height):
    """How far what a picture shows at these spots of a wall is in front of it, and how much it looks the way of the wall, along it and up."""
    a, b, long, into = wall
    p = _placed(wall, look, u, y, height)
    h, w = photo.shape[:2]
    there, n = _at(surface, *corners.project(p, cam, w, h), w, h)
    with np.errstate(all="ignore"):
        return (there - p)[..., [0, 2]] @ into, n[..., [0, 2]] @ into, n[..., [0, 2]] @ (b - a) / long, n[..., 1], p


def _free(loop, side):
    """Whether a wall ends in the room on its left and on its right, and does not meet the next one in a corner."""
    a, b, _, into = list(corners.walls(loop))[side]
    return (loop[side - 1] - a) @ into < 0, (loop[(side + 2) % len(loop)] - b) @ into < 0


def _look(photo, cam, surface, loop, height, side):
    """Where a picture shows a wall: its left and its right end, its foot and its top in metres, and the plane that it is measured in. The room is some centimetres off in each picture, and then a strip of the next wall or of the floor would be cut out with it."""
    wall = list(corners.walls(loop))[side]
    a, _, long, into = wall
    eye = corners.opened(cam)[0]
    ends, plane = np.array([0, long, 0, height]), np.zeros(3)
    if (eye[[0, 2]] - a) @ into <= .3:
        return None
    u, y = np.meshgrid(np.arange(CELL / 2, long, CELL), np.arange(CELL / 2, height, CELL))
    for turn in range(3):
        out, faces, _, _, p = _relief(photo, cam, surface, wall, (ends, plane), u, y, height)
        with np.errstate(all="ignore"):
            on = (faces > FACES) & (np.abs(out) < (OUT if not turn else 1.5 * LOW)) & _open(p, eye, loop, side)
        if on.sum() < PIECE / CELL ** 2:
            return None
        if not turn:  # the wall is behind all that stands at it, which seldom reaches up to the ceiling
            high = on & (y > .85 * height)
            n, edges = np.histogram(out[high if high.sum() * CELL ** 2 > PIECE else on], np.arange(-OUT, OUT + LEVEL, LEVEL))
            n = n + np.append(n[1:], 0)
            on &= np.abs(out - edges[np.flatnonzero(n > .25 * n.max())[0] + 1]) < 1.5 * LEVEL
        terms = np.stack([np.ones(on.sum()), u[on] / long, y[on] / height], -1)
        rest, fit = out[on], np.zeros(3)
        for _ in range(8):
            trust = 1 / (1 + ((rest - terms @ fit) / .03) ** 2)
            fit = np.linalg.solve((terms * trust[:, None]).T @ terms + np.diag([.01, 30, 30]), (terms * trust[:, None]).T @ rest)
        plane = plane + fit

    def share(own, other, axis):
        n = (own | other).sum(axis)
        return np.where(n > .3 * own.shape[axis], own.sum(axis) / np.maximum(n, 1), np.nan)

    with np.errstate(all="ignore"):
        near = np.arange(-min(REACH, .35 * long), min(REACH, .35 * long), CELL / 2)
        found = []
        for at, free in zip((near, long - near), _free(loop, side)):  # over what stands in a corner, but under what hangs over the edge where a wall ends
            out, faces, along, _, _ = _relief(photo, cam, surface, wall, (ends, plane), *np.meshgrid(at, np.arange(*((.1, .7) if free else (.78, .96)), .02) * height), height)
            on, off = (faces > FACES) & (np.abs(out) < LOW), (np.abs(along) > FACES) | (np.abs(out) > LOW)
            if free:
                off = (out < -OUT) | (np.abs(along) > FACES) & (out < LOW / 2)
                on = np.isfinite(out) & ~off
            found.append(_step(share(on, off, 0), at))
        left, right = found
        if left is None and right is not None:
            left = right - long
        if left is not None:
            ends[0], ends[1] = left, right if right is not None else long + left
        near, found = near[np.abs(near) < REACH / 2], []
        for at, way in ((near, 1), (height - near, -1)):
            out, faces, _, up, _ = _relief(photo, cam, surface, wall, (np.array([0, long, 0, height]), plane), *np.meshgrid(np.linspace(ends[0] + .1, ends[1] - .1, 80), at), height)
            found.append(_step(share((faces > FACES) & (np.abs(out) < LOW), up * way > FACES, 1), at))
        ends[2:] = [value if value is not None else ends[k + 2] for k, value in enumerate(found)]
    return ends, plane


def _together(views, surfaces, looks, loop, height, side):
    """The looks of a wall moved along it so that all pictures have the same things at the same places: those of the picture that shows most of it."""
    wall = list(corners.walls(loop))[side]
    u, y = np.meshgrid(np.arange(CELL / 2, wall[2], CELL), np.arange(CELL / 2, height, CELL))
    prints = {}
    for k, look in enumerate(looks):
        if look:
            photo, cam, _ = views[k]
            out, faces, *_, p = _relief(photo, cam, surfaces[k], wall, look, u, y, height)
            with np.errstate(all="ignore"):
                sharp = _sharp(photo, cam, p, [wall[3][0], 0, wall[3][1]])
                on = (np.abs(out) < STANDS) & (faces > FACES) & (sharp > BLUNT) & _open(p, corners.opened(cam)[0], loop, side)
            if on.any():
                x, at, _ = corners.project(p, cam, *photo.shape[1::-1])
                grey = sides.sampled(nd.gaussian_filter(photo, (*[.4 * CELL * float(np.median(sharp[on]))] * 2, 0)), x, at) @ sides.GREY
                lines = np.clip(grey - nd.gaussian_filter(grey, 6), -25, 25)
                prints[k] = np.where(on, lines, 0), on, float((np.minimum(sharp / FINE, 1) * on).sum())
    if len(prints) < 2:
        return looks
    best = max(prints, key=lambda k: prints[k][2])
    out, (first, there, _) = list(looks), prints[best]
    reach = min(round(REACH / CELL), u.shape[1] // 3)
    for k, (lines, on, _) in prints.items():
        if k != best:
            alike = np.full(2 * reach + 1, -1.)
            for by in range(-reach, reach + 1):
                own, other = (slice(max(-by, 0), u.shape[1] - max(by, 0)), slice(max(by, 0), u.shape[1] - max(-by, 0)))
                both = there[:, own] & on[:, other]
                if both.sum() * CELL ** 2 > ENOUGH:
                    a, b = first[:, own][both], lines[:, other][both]
                    alike[by + reach] = a @ b / max(np.linalg.norm(a) * np.linalg.norm(b), 1e-6)
            if alike.max() > max(ALIKE[0], alike[reach] + ALIKE[1]):
                ends, plane = out[k]
                out[k] = ends + np.array([1, 1, 0, 0]) * (int(alike.argmax()) - reach) * CELL, plane
    return out


def _stacked(piece):
    """The rows of a front, in two parts where a narrow one stands on a wide one."""
    def apart(some):
        wide = some.mean(0) > .5
        return (some != wide).sum() if len(some) else 0
    best = min(range(len(piece)), key=lambda k: apart(piece[:k]) + apart(piece[k:]))
    return [(0, best), (best, len(piece))] if apart(piece) - apart(piece[:best]) - apart(piece[best:]) > .06 * piece.size and best else [(0, len(piece))]


def _fronts(view, surface, look, wall, loop, height, side):
    """The fronts of what stands at a wall in a picture, as upright rectangles: how well it shows them, their left, right, low and high edge, and how far they are from the wall."""
    photo, cam, _ = view
    long, into = wall[2:]
    eye = corners.opened(cam)[0]
    fronts, u, y = [], *np.meshgrid(np.arange(CELL / 2, long, CELL), np.arange(CELL / 2, height, CELL))
    out, faces, *_, p = _relief(photo, cam, surface, wall, look, u, y, height)
    with np.errstate(all="ignore"):
        left = (faces > FACES) & (out > STANDS) & (out < OUT) & _open(p, eye, loop, side)
    while left.sum() > PIECE / CELL ** 2:
        n, edges = np.histogram(out[left], np.arange(STANDS, OUT + CELL, CELL))
        far = np.array([edges[nd.uniform_filter1d(n.astype(float), 3).argmax()] + CELL / 2, 0])
        left &= np.abs(out - far[0]) > LEVEL
        h, w = photo.shape[:2]
        for _ in range(3):  # it is measured a little askew
            spot = _placed(wall, look, u, y, height, far[0] + far[1] * u)
            there, n = _at(surface, *corners.project(spot, cam, w, h), w, h)
            with np.errstate(all="ignore"):
                off = (there - spot)[..., [0, 2]] @ into
                front = (np.abs(off) < LEVEL) & (n[..., [0, 2]] @ into > FACES)
            if front.sum() < PIECE / CELL ** 2:
                break
            slope = np.clip(np.polyfit(u[front], off[front], 1)[0], -.05, .05)
            far = far + [np.median(off[front] - slope * u[front]), slope]
        front = nd.binary_opening(nd.binary_closing(np.pad(front, 5), np.ones((7, 7)))[5:-5, 5:-5], np.ones((5, 5)))
        sharp = np.minimum(_sharp(photo, cam, spot, [into[0], 0, into[1]]) / FINE, 1)
        parts, _ = nd.label(front)
        for k, at in enumerate(nd.find_objects(parts), 1):
            for low, high in _stacked(parts[at] == k):
                piece = (parts[at] == k)[low:high]
                across, up = (np.flatnonzero(piece.mean(axis) > .4) for axis in (0, 1))
                if not len(across) or not len(up):
                    continue
                u0, u1, y0, y1 = at[1].start + across[0], at[1].start + across[-1] + 1, at[0].start + low + up[0], at[0].start + low + up[-1] + 1
                piece, good = front[y0:y1, u0:u1], float(sharp[y0:y1, u0:u1].mean())
                if piece.sum() * CELL ** 2 > PIECE and piece.mean() > .7 and min(piece.shape) * CELL > .25 and good > CLEAR:
                    fronts.append((good * piece.sum() * CELL ** 2, u0 * CELL, u1 * CELL, 0. if y0 * CELL < .3 else y0 * CELL, height if height - y1 * CELL < .1 else y1 * CELL, *far.tolist()))
    return fronts


def _front(view, surface, look, wall, height, front):
    """A front as a picture shows it, straight from ahead, and the edges that it really has there."""
    photo, cam, _ = view
    into = wall[3]
    _, u0, u1, y0, y1, *far = front
    h, w = photo.shape[:2]
    more = 2 * AROUND
    u, y = np.meshgrid(np.arange(u0 - more, u1 + more, 1 / FINE), np.arange(y1 + more, y0 - more, -1 / FINE))
    p = _placed(wall, look, u, y, height, far[0] + far[1] * u)
    x, at, z = corners.project(p, cam, w, h)
    there, _ = _at(surface, x, at, z, w, h)
    with np.errstate(all="ignore"):
        seen = np.abs((there - p)[..., [0, 2]] @ into) < LOW
    flat = sides.sampled(_soft(photo, _sharp(photo, cam, p, [into[0], 0, into[1]])), x, at)
    edge = 2 * round(more * FINE)
    grey = nd.gaussian_filter(flat.mean(-1), 1.5)
    cut = []
    for steps in (np.abs(np.gradient(grey, axis=0)).T, np.abs(np.gradient(grey, axis=1))):  # rows, then columns
        strong = np.median(steps[len(steps) // 6:-len(steps) // 6], 0)
        middle = len(strong) // 2
        ends_at = min(edge, middle)
        weight = np.exp(-((np.arange(ends_at) - ends_at / 2) / (ends_at / 3)) ** 2)
        first, last = (strong[:ends_at] * weight).argmax(), len(strong) - 1 - (strong[::-1][:ends_at] * weight).argmax()
        cut.append((int(first) + 1, int(last)))
    (up, low), (first, last) = cut
    if y0 == 0:
        low = len(flat) - round(more * FINE)
    if y1 == height:
        up = round(more * FINE)
    flat, seen = flat[up:low, first:last], seen[up:low, first:last]
    if not seen.any():
        return None
    near = nd.distance_transform_edt(~seen, sampling=(.1, 1), return_distances=False, return_indices=True)  # it goes on up and down
    return np.where(seen[..., None], flat, flat[tuple(near)]) if seen.mean() < .98 else flat, u0 - more + first / FINE, y1 + more - up / FINE


def _apart(fronts):
    """Each front once, from the picture that shows it best."""
    out = []
    for front in sorted(fronts, reverse=True):
        _, u0, u1, y0, y1, *_ = front
        if all(max(min(u1, o[2]) - max(u0, o[1]), 0) * max(min(y1, o[4]) - max(y0, o[3]), 0) < .15 * (u1 - u0) * (y1 - y0) for o in out):
            out.append(front)
    return out


def _aside(turned):
    """The sides of niches and of steps in a wall: what looks along the wall, as high as a door."""
    parts, _ = nd.label(nd.binary_opening(turned, np.ones((9, 9))))
    out = np.zeros(turned.shape, bool)
    for k, at in enumerate(nd.find_objects(parts), 1):
        if at[0].stop - at[0].start > NICHE * len(turned):
            part = parts[at] == k
            part = part[part.any(1)]
            first, last = np.median(part.argmax(1)), part.shape[1] - np.median(part[:, ::-1].argmax(1))
            out[at[0], at[1].start + int(first):at[1].start + int(last)] = True
    return out


def _wall(view, surface, look, loop, height, side, fronts):
    """A wall as a picture shows it, where it is seen, and how sharp. Nothing that stands in front of it is on it."""
    photo, cam, _ = view
    wall = list(corners.walls(loop))[side]
    w, h = round(wall[2] * FINE), round(height * FINE)
    if look is None:
        return np.zeros((h, w, 3)), np.zeros((h, w), bool), np.zeros((h, w))
    u, y = np.meshgrid((np.arange(w) + .5) / FINE, height - (np.arange(h) + .5) / FINE)
    out, faces, along, _, p = _relief(photo, cam, surface, wall, look, u, y, height)
    tall, wide = photo.shape[:2]
    x, at, _ = corners.project(p, cam, wide, tall)
    sharp = _sharp(photo, cam, p, [wall[3][0], 0, wall[3][1]])
    with np.errstate(all="ignore"):
        before = nd.binary_opening((out > STANDS) | (out > LOW / 3) & (faces < .5), np.ones((9, 9)))
        before |= _aside(np.abs(along) > FACES)
        askew = (np.abs(out) > LOW) | (faces < .5)
    before = nd.maximum_filter(before, 2 * round(AROUND * FINE) + 1)
    first, last = (CORNER * (1 + free) for free in _free(loop, side))
    seen = np.isfinite(out) & ~before & (sharp > BLUNT) & (u > first) & (wall[2] - u > last)
    n = len(loop)
    for other, at_end in ((side - 1) % n, False), ((side + 1) % n, True):  # what stands in the corner at the next wall
        long = np.linalg.norm(loop[(other + 1) % n] - loop[other])
        for _, u0, u1, y0, y1, far, _ in fronts[other]:
            if (u0 if at_end else long - u1) < .4:
                seen &= ((wall[2] - u if at_end else u) > far + 2 * AROUND) | (y > y1 + 2 * AROUND) | (y < y0 - 2 * AROUND)
    if seen.any():
        photo = _soft(photo, sharp[seen])
    return sides.sampled(photo, x, at), seen, np.minimum(np.maximum(sharp, 0) / FINE, 1) * seen * np.where(askew, ASKEW, 1)


def _cut(photo, cam, depth, loop, height, side, taken):
    """The floor or the ceiling as a picture shows it, where it is seen, and how sharp. What stands in front of it is left out."""
    p, face, own = _points(loop, height, side)
    h, w = photo.shape[:2]
    x, y, z = corners.project(p, cam, w, h)
    eye = corners.opened(cam)[0]
    sharp = _sharp(photo, cam, p, face)
    edge = 2 * round((EAVES if side == "ceiling" else EDGE) * FINE) + 1
    hidden = nd.maximum_filter(~_open(p, eye, loop, side) & own, edge)
    shown = depth[np.clip(np.nan_to_num(y) / h * len(depth), 0, len(depth) - 1).astype(int), np.clip(np.nan_to_num(x) / w * depth.shape[1], 0, depth.shape[1] - 1).astype(int)]
    moved = (shown / np.maximum(z, .1) - 1)[..., None] * (p - eye)  # from the side to what is seen there
    hidden |= nd.maximum_filter(((moved @ face > LOW) | taken) & own, 2 * round(AROUND * FINE) + 1)
    seen = own & ~hidden & (z > .1) & (np.minimum(x, w - x) > RIM * w) & (np.minimum(y, h - y) > RIM * w) & (sharp > BLUNT)
    if seen.any():
        photo = _soft(photo, sharp[seen])
    return sides.sampled(photo, x, y), seen, np.minimum(sharp / FINE, 1) * seen


def _joined(cuts):
    """A side from all pictures that show it: the sharpest first, or an earlier one that is almost as good, since later ones were painted after it. Each other one is used where it shows more, in the same light. Where both show it they meet at the column where they differ least and beside which each shows it best."""
    worth = [cut[2].sum() for cut in cuts]
    flat, seen, good = first = next(cut for cut, w in zip(cuts, worth) if w >= AS_GOOD * max(worth))
    for more, there, better in sorted((cut for cut in cuts if cut is not first), key=lambda cut: -(cut[1] & ~seen).sum()):
        if (there & ~seen).sum() < ENOUGH * FINE ** 2:
            continue
        both = seen & there
        keep = seen.copy()
        if both.mean() > .02:
            more = more * np.clip(np.median(flat[both], 0) / np.maximum(np.median(more[both], 0), 1), .6, 1.6)
            columns = np.flatnonzero(both.mean(0) > .5 * both.mean(0).max())
            apart = nd.gaussian_filter1d((np.abs(flat - more).mean(-1) * both).sum(0)[columns] / both.sum(0)[columns], 3)
            middle = columns[len(columns) // 2]
            left = there[:, :middle].sum() - seen[:, :middle].sum() > there[:, middle:].sum() - seen[:, middle:].sum()
            gain = np.cumsum(((AS_GOOD * better - good) * both).sum(0)[columns] / both.sum(0)[columns]) / FINE
            seam = columns[(apart / 255 - (gain if left else gain[-1] - gain)).argmin()]
            keep[:, :seam] &= ~there[:, :seam] | (not left)
            keep[:, seam:] &= ~there[:, seam:] | bool(left)
        flat, seen, good = np.where(keep[..., None], flat, more), seen | there, np.where(keep, good, better)
    return flat, seen


def _plain(flat, seen):
    """The colour of a wall in each row where no picture shows it: its most common colour, with its moulding and its skirting board."""
    some = flat[seen]
    kinds, n = np.unique((some // 24).astype(int) @ [1, 16, 256], return_counts=True)
    common = np.median(some[(some // 24).astype(int) @ [1, 16, 256] == kinds[n.argmax()]], 0)
    rim = np.zeros(seen.shape, bool)
    high = round(sides.RIM * len(seen))
    bare = seen & (np.abs(flat - common).max(-1) < PLAIN)
    rim[:high] = rim[-high:] = bare.sum(0) > .5 * seen.sum(0)  # not under a window or over a cabinet
    return sides._rows(flat, seen & rim | bare)


def _tiles(flat, seen):
    """A ceiling of tiles, dead straight and as large as the pictures show them. Nothing where they show no even tiles."""
    grey = flat @ sides.GREY
    lines = np.where(nd.binary_erosion(seen, iterations=8), nd.gaussian_filter(grey, 1.5) - nd.gaussian_filter(grey, .12 * FINE), 0)
    plain = np.median(flat[seen], 0)
    out = np.tile(plain, (*seen.shape, 1))
    for axis in (0, 1):
        n = np.maximum(seen.sum(axis), 1)
        strong = nd.gaussian_filter1d(np.maximum(-lines.sum(axis) / n, 0) * (n > .3 * n.max()), 2)
        best = max(((strong[at].mean() / (strong[(at + step / 2).round().astype(int) % len(strong)].mean() + strong.mean()), step, first)
                    for step in range(round(TILE[0] * FINE), round(TILE[1] * FINE), 2) for first in range(0, step, 2)
                    for at in [np.arange(first, len(strong), step)] if (n[at] > .3 * n.max()).sum() > 2), default=(0, 0, 0))
        if best[0] < 1.5:
            return None
        for at in range(best[2], len(strong), best[1]):
            out[(slice(None), slice(max(at - 1, 0), at + 2))[::1 if axis == 0 else -1]] = plain * .72
    return out


def _own(flat, seen, rows):
    """Where a wall is seen, without the slivers of the next wall and its cabinets at its two ends, and of what a picture cuts off."""
    strange = nd.binary_dilation(seen & (np.abs(flat - rows).max(-1) > PLAIN), iterations=3)
    foreign, thin = np.zeros(seen.shape, bool), strange & ~nd.binary_opening(strange, np.ones((1, round(SLIVER * FINE))))
    beside = nd.binary_dilation(~seen, np.ones((1, 9)))
    for some, at_ends in (strange, True), (thin, False):
        parts, _ = nd.label(some)
        for k, (up, across) in enumerate(nd.find_objects(parts), 1):
            part = parts[up, across] == k
            end = min(across.start, seen.shape[1] - across.stop) / FINE
            if part.shape[1] < SLIVER * FINE and (end < CORNER + AROUND if at_ends else end > 2 * SLIVER and len(part) > .7 * TALL * FINE and (part & beside[up, across]).any(1).mean() > .8):
                foreign[up, across] |= part
    return seen & ~nd.binary_dilation(foreign, iterations=4)


def _filled(flat, seen, rows):
    """A wall of which little is seen: its plain colours go on over narrow gaps, and up and down in a column that is seen in part."""
    flat, seen = flat.copy(), seen.copy()
    columns = np.broadcast_to(seen.mean(0) > PARTLY, seen.shape)
    gaps = nd.binary_closing(np.pad(seen, ((0, 0), (GAP, GAP))), np.ones((1, GAP)))[:, GAP:-GAP]
    for there, ways in (gaps, (1, 1)), (columns, (1, 1e4)), (nd.binary_closing(np.pad(columns, ((0, 0), (GAP, GAP))), np.ones((1, GAP)))[:, GAP:-GAP], (1e4, 1)):
        near = flat[tuple(nd.distance_transform_edt(~seen, sampling=ways, return_distances=False, return_indices=True))]
        there = there & ~seen
        there &= (np.abs(near - rows).max(-1) * there).sum(0) < PLAIN * np.maximum(there.sum(0), 1)
        flat[there] = nd.gaussian_filter(near, (4, 4, 0))[there]
        seen |= there
    return flat, seen


def _around(flat, seen, reaches=(2, .5, .1)):
    """The colour of a floor or a ceiling around what the pictures show of it, without an edge where that ends."""
    out = np.median(flat[seen], 0)
    for reach in reaches:  # metres
        share = nd.gaussian_filter(seen.astype(np.float32), reach * FINE, mode="constant")
        some = nd.gaussian_filter(np.where(seen[..., None], flat, 0), (reach * FINE, reach * FINE, 0), mode="constant")
        near = np.minimum(share * 4, 1)[..., None]
        out = out * (1 - near) + some / np.maximum(share, 1e-3)[..., None] * near
    return out


def sheet(views, loop, height):
    """The draft of the whole room. views: from corners.seen, the photo first"""
    at, (width, tall) = places(loop, height)
    names = [*order(loop), "ceiling", "floor"]
    with ThreadPoolExecutor() as pool:
        depths = list(pool.map(lambda view: _depth(view[1], view[2], loop, height), views))
        taken = {side: _taken(views, depths, loop, height, side) for side in names[-2:]}
        surfaces = list(pool.map(lambda view, depth: _surface(view[1], view[2], depth), views, depths))
        walls = list(corners.walls(loop))
        looks = {side: list(pool.map(lambda view, surface: _look(*view[:2], surface, loop, height, side), views, surfaces)) for side in names[:-2]}
        looks = {side: _together(views, surfaces, looks[side], loop, height, side) for side in looks}
        fronts = {side: _apart([(*front, k) for k, look in enumerate(looks[side]) if look for front in _fronts(views[k], surfaces[k], look, walls[side], loop, height, side)]) for side in looks}
        bare = {side: [front[:7] for front in fronts[side]] for side in fronts}
        cuts = dict(zip(names, pool.map(lambda side: _joined([_wall(view, surface, look, loop, height, side, bare) for view, surface, look in zip(views, surfaces, looks[side])] if side in looks else [_cut(photo, cam, depth, loop, height, side, taken[side]) for (photo, cam, _), depth in zip(views, depths)]), names)))
        prints = {side: [_front(views[k], surfaces[k], looks[side][k], walls[side], height, front) for *front, k in fronts[side]] for side in fronts}
    kind = lined(*cuts["ceiling"])
    rows = {side: _plain(*cuts[side]) for side in names[:-2] if cuts[side][1].any()}
    whole = {}
    for side, (flat, seen) in cuts.items():
        if side in names[:-2]:
            rest = rows.get(side, next(iter(rows.values())))
            most = side in rows and seen.mean() > MOST
            if side in rows:
                seen = _own(flat, seen, rest)
            if most and seen.any():
                far, near = nd.distance_transform_edt(~seen, return_indices=True)
                near = nd.gaussian_filter(flat[tuple(near)], (4, 4, 0))
                low = slice(-round(TALL * FINE), -round(.25 * FINE))
                hue = (near - rest)[low] - (near - rest)[low].mean(-1, keepdims=True)
                door = np.median(np.abs(hue).max(-1), 0) > PLAIN  # what stands on the floor does not go on
                rest = np.where(((far < NEAR * FINE) & ~door)[..., None], near, rest)
            elif seen.any():
                flat, seen = _filled(flat, seen, rest)
        else:
            seen = seen & inside(loop, side, seen.shape[1], seen.shape[0]).astype(bool)
            sure = nd.binary_erosion(seen, iterations=round((SHY if side == "ceiling" else EDGE) * FINE))
            seen = sure if sure.any() else seen
            even = _tiles(flat, seen) if side == "ceiling" and kind == "grid" else None
            if even is not None:
                flat, seen = even, np.ones(seen.shape, bool)
            rest = sides.UNSEEN if not seen.any() else sides._beams(flat, seen) if side == "ceiling" and kind else _around(flat, seen, (2,) if side == "ceiling" else (2, .5, .1))
            if side == "ceiling" and not kind:
                seen = np.zeros(seen.shape, bool)  # a ceiling without lines is plain
        whole[side] = np.where(seen[..., None], flat, rest)
        for piece, u, y in filter(None, prints.get(side, [])):
            x, down = max(round(u * FINE), 0), max(round((height - y) * FINE), 0)
            piece = piece[:whole[side].shape[0] - down, :whole[side].shape[1] - x]
            whole[side][down:down + piece.shape[0], x:x + piece.shape[1]] = piece
    grey = float(np.median(np.concatenate([flat[::8, ::8].reshape(-1, 3) for flat in whole.values()]) @ sides.GREY)) / 255
    lift = min(1, math.log(sides.BRIGHT) / math.log(min(max(grey, .01), .99)))
    out = Image.new("RGB", (width, tall), sides.PAPER)
    for side, (x, y, right, low) in at.items():
        w, h = right - x, low - y
        out.paste(sides.image(255 * (np.clip(whole[side], 0, 255) / 255) ** lift).resize((w, h), Image.LANCZOS), (x, y), Image.fromarray(inside(loop, side, w, h)))
    return sides.pixels(out)


def _reach(lines, paper, near, there):
    """Where a side begins and ends across these lines, which go so many pixels beyond it: up to where there is nothing but paper, or a dim border that was painted around it.
    there: what of the lines is in the room. A floor may reach its edge only with a narrow part."""
    far = np.percentile(np.abs(lines - paper).max(-1), 100 - 20 * min(there[0].mean(), there[-1].mean()), axis=1)
    def end(way, moved=0):
        none = nd.binary_opening(way < INK * np.median(way[near + moved + 4:near + moved + 16]), np.ones(3))
        return int(np.flatnonzero(none[:near + moved + LATE]).max(initial=-1)) + 1
    first, last = end(far), end(far[::-1])
    return end(far, max(near - last, 0)), len(lines) - end(far[::-1], max(near - first, 0))  # a side that begins further out was moved, so its other end lies further in


def found(painted, loop, height):
    """Where the sides lie on the painted sheet: the model paints them a little larger or beside their place."""
    at, _ = places(loop, height)
    near = at["ceiling"][1] * 2 // 5
    paper = np.median(painted[:near].reshape(-1, 3), 0)
    out = {}
    for side, (x, y, right, low) in at.items():
        some = painted[y - near:low + near, x - near:right + near]
        there = inside(loop, side, right - x, low - y)
        top, foot = _reach(some[:, near:-near], paper, near, there)
        first, last = _reach(some[near:-near].swapaxes(0, 1), paper, near, there.T)
        out[side] = x - near + first, y - near + top, x - near + last, y - near + foot
    return out


def closed(painted, box):
    """The painted sides without the gaps, as the room is when it is cut open: its walls as one strip, the ceiling above the far wall and the floor below it. The app knows it too: laidFlat in walls.ts."""
    loop, height = np.array(box["loop"]) / 100, box["h"] / 100
    size, at = places(loop, height)[0], found(painted, loop, height)
    parts = {}
    for side, (x, y, right, low) in at.items():
        flat = Image.fromarray(painted[y + 1:low - (FOOT if side in order(loop) else 1), x + 1:right - 1].astype(np.uint8))
        parts[side] = np.asarray(flat.resize((size[side][2] - size[side][0], size[side][3] - size[side][1]), Image.LANCZOS))
    strip = np.concatenate([parts[k] for k in order(loop)], 1)
    ends, before = [], sum(parts[k].shape[1] for k in order(loop)[:1])
    for side in ("ceiling", "floor"):
        more = strip.shape[1] - parts[side].shape[1]
        first = min(before, more)
        there = inside(loop, side, *parts[side].shape[1::-1])
        near = nd.distance_transform_edt(~nd.binary_erosion(there, iterations=3), return_distances=False, return_indices=True)
        there = nd.binary_dilation(there, iterations=2)[..., None]  # so that no paper gets in at an edge
        ends.append(np.pad(np.where(there, parts[side][tuple(near)], sides.PAPER[0]), ((0, 0), (first, more - first), (0, 0)), constant_values=sides.PAPER[0]))
    return np.concatenate([ends[0], strip, ends[1]])
