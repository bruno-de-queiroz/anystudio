"""A closed room as flat pictures of its sides. They are cut out of its pictures, laid out apart from each other on one sheet and painted together, once. Without the gaps they are its panorama: a box that is cut open."""
import math
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image
from scipy import ndimage as nd

from . import inside

WALLS = "far", "left", "right", "near"
SIDES = *WALLS, "floor", "ceiling"
LONG = 1024  # pixels of the longer edge of a side while it is measured
WIDE = 1536  # pixels of the sheet with all sides
GAP = .7  # metres between them
PAPER = 38, 38, 38  # around the box
GREY = .3, .59, .11
BRIGHT = .42  # how bright the draft of a dark room becomes
UNSEEN = 128, 128, 128
RIM = .14  # of a wall: no moulding or skirting board is higher
ENOUGH = .3  # of the length of a beam
INK = 12  # how far a side is from the colour of the paper
OTHER = 40  # how far a door is from the colour of its wall
GOOD = .35  # of what the best view shows of a side
THIN = 140  # pixels: lower walls than this are painted too high, over the floor
STRANGE = .2  # of what two pictures show of the same side


def pixels(im):
    return np.asarray(im.convert("RGB"), dtype=np.float32)


def image(a):
    return Image.fromarray(np.clip(a + .5, 0, 255).astype(np.uint8))


def extent(box, side):
    """How wide and how high a side is, in metres."""
    wide, deep = ((box[k][1] - box[k][0]) / 100 for k in "xz")
    return {"left": (deep, box["h"] / 100), "right": (deep, box["h"] / 100), "floor": (wide, deep), "ceiling": (wide, deep)}.get(side, (wide, box["h"] / 100))


def size(box, side, long=LONG):
    w, h = extent(box, side)
    k = long / max(w, h) / 32  # Qwen takes a picture as it is only at multiples of 32
    return max(2, round(w * k)) * 32, max(2, round(h * k)) * 32


def points(box, side, u, v):
    """The points of the room at u and v of a side, 0 to 1 from the left and from the top, as somebody in the room sees it. The floor and the ceiling have the far wall on top and at the bottom."""
    (left, right), (far, near), top = np.array(box["x"]) / 100, np.array(box["z"]) / 100, box["h"] / 100
    across, deep, none = left + (right - left) * u, far + (near - far) * v, 0 * u
    x, y, z = {
        "left": (none + left, top * (1 - v), near + (far - near) * u), "right": (none + right, top * (1 - v), far + (near - far) * u),
        "far": (across, top * (1 - v), none + far), "near": (right + (left - right) * u, top * (1 - v), none + near),
        "floor": (across, none, deep), "ceiling": (across, none + top, near + (far - near) * v),
    }[side]
    s, c = math.sin(math.radians(box.get("a") or 0)), math.cos(math.radians(box.get("a") or 0))
    return np.stack([x * c + z * s, y, z * c - x * s], -1)


def sampled(picture, x, y):
    return np.stack([nd.map_coordinates(picture[..., c], [y, x], order=1, mode="nearest") for c in range(3)], -1)


def fitted(p, box, cam, walls):
    """Points of the room where a picture has them. The model paints a view a little wider or deeper than the room is. walls: where that view has its walls, in cm like in the box, and None where it does not see one."""
    s, c = math.sin(math.radians(box.get("a") or 0)), math.cos(math.radians(box.get("a") or 0))
    turned = lambda v, s: np.stack([v[..., 0] * c - v[..., 2] * s, v[..., 1], v[..., 0] * s + v[..., 2] * c], -1)
    eye = turned(inside.opened(cam)[0][:3], s)
    v = turned(p, s) - eye
    for i, (wall, seen) in enumerate(zip([*box["x"], *box["z"]], walls)):
        axis = i // 2 * 2
        grow = 1 if seen is None else (wall / 100 - eye[axis]) / (seen / 100 - eye[axis])
        if .5 < grow < 2:
            v[..., axis] /= np.where((v[..., axis] > 0) == bool(i % 2), grow, 1)
    return turned(v + eye, -s)


def shown(photo, cam, box, side, walls=(None,) * 4, more=0):
    """What a picture of the room shows of a side, and where. more: how many rows above and below it too."""
    w, h = size(box, side)
    p = fitted(points(box, side, *np.meshgrid((np.arange(w) + .5) / w, (np.arange(-more, h + more) + .5) / h)), box, cam, walls)
    x, y, z = inside.project(p, inside.opened(cam)[0], photo.shape[1], photo.shape[0])
    x, y = x - .5, y - .5
    seen = (z > .1) & (x > 2) & (y > 2) & (x < photo.shape[1] - 3) & (y < photo.shape[0] - 3)
    return sampled(photo, np.where(seen, x, 0), np.where(seen, y, 0)), seen


def _lines(steps, inner, most):
    """The long, nearly level lines of a picture: the row, the first and the last column, and how much each one leans."""
    h, w = steps.shape
    found = []
    for v in (steps, -steps):
        parts, _ = nd.label(inner & (v > 1.5) & (v >= np.roll(v, 1, 0)) & (v >= np.roll(v, -1, 0)), np.ones((3, 3)))
        for n, (rows, cols) in enumerate(nd.find_objects(parts), 1):
            if cols.stop - cols.start < max(40, w * .06) or rows.stop - rows.start > (cols.stop - cols.start) * .15 + 3:
                continue
            y, x = np.nonzero(parts[rows, cols] == n)
            lean, start = np.polyfit(x, y, 1)
            if abs(lean) < most and np.abs(start + lean * x - y).mean() < 1.5:
                found.append((rows.start + y.mean(), cols.start, cols.stop, lean))
    return np.array(found).reshape(-1, 4).T


def _off(steps, inner, most):
    """How far the level lines have gone up or down at each point, from the middle on. A painted room is not in perfect perspective: a skirting board can bend on its way."""
    h, w = steps.shape
    at, first, last, lean = _lines(steps, inner, most)
    if not len(at):
        return np.zeros((h, w), np.float32)
    y, x = np.mgrid[:40, :40].reshape(2, -1, 1) * np.array([h, w]).reshape(2, 1, 1) / 39
    away = (y - at) ** 2 + (np.maximum(np.maximum(first - x, x - last), 0) / 2) ** 2
    order = np.argsort(lean)
    near = ((last - first) ** 2 / (away + (h * .02) ** 2) ** 2)[:, order]
    half = np.cumsum(near, 1) >= near.sum(1, keepdims=True) / 2
    leans = nd.gaussian_filter(lean[order][half.argmax(1)].reshape(40, 40), .7, mode="nearest")
    leans = nd.map_coordinates(leans, np.mgrid[:h, :w] * np.array([39 / (h - 1), 39 / (w - 1)]).reshape(2, 1, 1), order=1)
    off = np.cumsum(leans, 1)
    return (off - off[:, [int(np.nonzero(inner)[1].mean())]]).astype(np.float32)


def squared(flat, seen):
    """A flat side whose lines are exactly upright and level: a door that leans is painted leaning."""
    h, w = seen.shape
    at_y, at_x = np.mgrid[:h, :w].astype(np.float32)
    now, there = flat, seen
    for most in (.13, .06, .03, .03):
        gy, gx = np.gradient(nd.gaussian_filter(now.mean(-1), 1.5))
        inner = nd.binary_erosion(there, iterations=9)
        if not inner.any():
            break
        y, x = np.mgrid[:h, :w].astype(np.float32)
        to = [y + _off(gy, inner, most), x + _off(gx.T, inner.T, most).T]
        at_x, at_y = (nd.map_coordinates(v, to, order=1, mode="nearest") for v in (at_x, at_y))
        there = nd.map_coordinates(seen.astype(np.float32), [at_y, at_x], order=1) > .99
        now = sampled(flat, at_x, at_y)
    return now, there


def _end(flat, seen, more):
    """How many rows the wall goes on below what was measured, up to the last long level line: the foot of its skirting board."""
    w = seen.shape[1]
    inner = seen.copy()
    inner[:, :w // 30] = inner[:, -w // 30:] = False
    steps = np.gradient(nd.gaussian_filter1d(nd.gaussian_filter1d(flat, 1.2, axis=0), 2, axis=1), axis=0)[-2 * more:]
    line = np.array([np.abs(np.median(row[on], 0)).max() if on.sum() > w * .06 else 0 for row, on in zip(steps, inner[-2 * more:])])
    peaks = [i for i in range(more, 2 * more - 1) if line[i] > max(1.2, .3 * line.max()) and line[i] >= line[i - 1] and line[i] >= line[i + 1]]
    return peaks[-1] - more + 1 if peaks else 0


def _rows(flat, seen):
    """The colour of a wall in each row, without what hangs on it."""
    h, w = seen.shape
    inner = seen.copy()
    inner[:, :w // 40] = inner[:, -w // 40:] = False
    inner = inner if inner.any() else seen
    low = inner.copy()
    low[:h * 7 // 10] = low[h * 7 // 8:] = False  # under the windows and above the skirting board
    wall = np.median(flat[low if low.any() else inner], 0)
    rows = np.full((h, 3), np.nan, np.float32)
    for y in range(h):
        row = flat[y][inner[y]]
        if h * RIM < y < h * (1 - RIM):
            row = row[np.abs(row - wall).max(-1) < OTHER]
        if len(row) > w * .01:
            rows[y] = np.median(row, 0)
    known_rows = np.flatnonzero(~np.isnan(rows[:, 0]))
    return np.stack([np.interp(np.arange(h), known_rows, rows[known_rows, c]) for c in range(3)], -1)[:, None]


def _beams(flat, seen):
    """The colour of a ceiling where no picture shows it: its beams go on, across or along the room, whatever is seen better."""
    even = np.median(flat[seen], 0)

    def lines(flat, seen):
        return np.stack([np.median(row[on], 0) if on.mean() > ENOUGH else even for row, on in zip(flat, seen)])[:, None]

    across, along = lines(flat, seen), lines(flat.swapaxes(0, 1), seen.T)
    return across if across.std() > along.std() else along.swapaxes(0, 1)


def _own(flat, seen, rows, side):
    """What of a side wall is its own: a lamp or a plant of the far wall stands out in front of its far end."""
    most = seen.shape[1] // 8
    end = np.s_[:, :most] if side == "right" else np.s_[:, :-most - 1:-1]  # from the corner on
    strange = nd.binary_dilation(seen[end] & (np.abs(flat - rows)[end].max(-1) > OTHER), iterations=3)
    parts, _ = nd.label(strange)
    foreign = np.isin(parts, np.setdiff1d(parts[:, :most // 10], np.append(parts[:, -1], 0)))
    own = seen.copy()
    own[end] &= ~nd.binary_dilation(foreign, iterations=4)
    own[end][:, :most // 6] = False  # the line of the corner
    return own


def _cut(photo, cam, box, side, walls=(None,) * 4):
    """A side as a picture shows it, square, and where it is seen. A wall goes from its moulding to the foot of its skirting board."""
    if side not in WALLS:
        return squared(*shown(photo, cam, box, side, walls))
    h = size(box, side)[1]
    more = round(h * .06)
    flat, seen = squared(*shown(photo, cam, box, side, walls, more))
    if not seen.any():
        return flat, seen
    top, low = _end(flat[::-1], seen[::-1], more), _end(flat, seen, more)
    flat, seen = flat[more - top:h + more + low], seen[more - top:h + more + low]
    return flat, _own(flat, seen, _rows(flat, seen), side) if side in ("left", "right") else seen


def _together(cuts):
    """A side from all pictures that show it, and around the first the others in its light. The photo leads where it shows a good part, else the one that shows most: a view was painted and may have lost or moved something."""
    most = max(seen.mean() for _, seen in cuts)
    leads = int(cuts[0][1].mean() > most * GOOD)
    (flat, seen), *others = [cuts[0]] * leads + sorted(cuts[leads:], key=lambda cut: -cut[1].mean())
    for more, there in others:
        if not there.any():
            break
        k = [a / b for a, b in zip(seen.shape, there.shape)]
        more, there = nd.zoom(more, (*k, 1), order=1), nd.zoom(there, k, order=0)
        both = seen & there
        if both.any():
            more = more * np.clip(np.median(flat[both], 0) / np.maximum(np.median(more[both], 0), 1), .6, 1.6)
            if (np.abs(flat - more)[both].max(-1) > OTHER).mean() > STRANGE:
                continue
        flat, seen = np.where(seen[..., None], flat, more), seen | there
    return flat, seen


def _places(at, extents, whole, width, height):
    """Where each side is in a picture of all of them, in pixels."""
    k = width / whole[0], height / whole[1]
    return {side: tuple(round(v * k[n % 2]) for n, v in enumerate((x, y, x + extents[side][0], y + extents[side][1]))) for side, (x, y) in at.items()}


def _apart(box):
    """Where each side is when they lie apart: the walls in one row, the ceiling above the far wall and the floor below it. In metres."""
    e = {side: extent(box, side) for side in SIDES}
    at, x, high = {}, GAP, 2 * GAP + e["floor"][1]
    for side in ("left", "far", "right", "near"):
        at[side] = x, high
        x += e[side][0] + GAP
    at["ceiling"], at["floor"] = (at["far"][0], GAP), (at["far"][0], high + e["far"][1] + GAP)
    return at, e, (x, at["floor"][1] + e["floor"][1] + GAP)


def thin(box):
    """If a room is so long that its walls are thin on the sheet."""
    _, extents, whole = _apart(box)
    return extents["far"][1] * WIDE / whole[0] < THIN


def sheet(pictures, box, width=WIDE):
    """The draft of a whole room: its sides cut out of its pictures, laid flat, and apart from each other, so that no light and no corner is painted between them. pictures: [(photo, camera, walls)]"""
    at, extents, whole = _apart(box)
    height = round(whole[1] * width / whole[0] / 32) * 32
    with ThreadPoolExecutor() as pool:
        cut = [[pool.submit(_cut, photo, cam, box, side, walls) for photo, cam, walls in pictures] for side in SIDES]
        cuts = dict(zip(SIDES, pool.map(lambda parts: _together([part.result() for part in parts]), cut)))
    rows = {side: _rows(*cuts[side]) for side in ("left", "right", "far", "near") if cuts[side][1].any()}
    whole_sides = {}
    for side, (flat, seen) in cuts.items():
        if side in WALLS and rows:  # where no picture shows it the wall goes on, each row in its own colour: so a moulding and a skirting board run on
            rest = rows.get(side, next(iter(rows.values())))
            flat = np.where(seen[..., None], flat, rest) if side in rows else np.repeat(rest, 32, 1)
        else:
            sure = nd.binary_erosion(seen, iterations=6)
            flat = np.where(sure[..., None], flat, (_beams(flat, sure) if side == "ceiling" else np.median(flat[sure], 0)) if sure.any() else UNSEEN)
        whole_sides[side] = flat
    # the edges of a dark room are lost on the dark paper, and a light paper gets into the sides
    grey = float(np.median(np.concatenate([flat[::8, ::8].reshape(-1, 3) for flat in whole_sides.values()]) @ GREY)) / 255
    lift = min(1, math.log(BRIGHT) / math.log(min(max(grey, .01), .99)))
    out = Image.new("RGB", (width, height), PAPER)
    for side, (x, y, right, low) in _places(at, extents, whole, width, height).items():
        out.paste(image(255 * (np.clip(whole_sides[side], 0, 255) / 255) ** lift).resize((right - x, low - y), Image.LANCZOS), (x, y))
    return pixels(out)


def laid(box):
    """Where each side is when the box is cut open and laid flat, in metres from the left and from the top, and how large all of it is. The app knows it too: laidFlat in walls.ts."""
    (wide, deep), high = extent(box, "floor"), box["h"] / 100
    at = {"left": (0, deep), "far": (deep, deep), "right": (deep + wide, deep), "near": (deep + wide, deep + high), "floor": (deep, deep + high), "ceiling": (deep, 0)}
    return at, (deep + wide + max(wide, deep), deep + high + max(deep, high))


def _reach(lines, paper):
    """Where a side begins and ends in these lines across it: up to where there is nothing but paper."""
    bare = nd.binary_opening(np.percentile(np.abs(lines - paper).max(-1), 90, axis=1) < INK, np.ones(5))
    part = len(lines) // 3  # a side is never painted that much smaller, but its middle may be as dark as the paper
    before, after = np.flatnonzero(bare[:part]), np.flatnonzero(bare[-part:])
    return (before[-1] + 3 if len(before) else 0), len(lines) - (part - after[0] + 2 if len(after) else 0)


def closed(painted, box):
    """The painted sides without the gaps between them, as the box that is their panorama."""
    at, extents, whole = _apart(box)
    height, width = painted.shape[:2]
    k = width / whole[0]
    paper = np.median(painted[:round(GAP * k / 2)].reshape(-1, 3), 0)
    ends, room = laid(box)
    out = Image.new("RGB", tuple(round(v * k) for v in room), PAPER)
    to = _places(ends, extents, room, *out.size)
    near = round(GAP * k * .8)  # a side may be painted a little smaller or larger than its draft
    for side, (x, y, right, low) in _places(at, extents, whole, width, height).items():
        some = painted[y - near:low + near, x - near:right + near]
        down, across = (near + (n - 2 * near) // 4 for n in some.shape[:2])
        top, foot = _reach(some[:, across:-across], paper)
        first, last = _reach(some[down:-down].swapaxes(0, 1), paper)
        x, y, right, low = to[side]  # without the light line that is painted along an edge
        out.paste(image(some[top:foot, first + 2:last - 2]).resize((right - x, low - y), Image.LANCZOS), (x, y))
    return pixels(out)
