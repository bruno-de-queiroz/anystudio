"""A room with any number of walls as flat pictures of its sides, like sides.py does it for a box. Each side is cut straight out of the pictures where the corners say that it is.
The walls lie in one row as they follow each other, the ceiling above them and the floor below, both in the shape of the room."""
import colorsys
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
LATE = 9  # pixels that a side is painted smaller at most
FINE = 130  # pixels for a metre of a side while it is cut out
BLUNT = 25  # pixels of a picture for a metre of a side: less is smeared
ENOUGH = 1.2  # square metres: less of a side is not worth another picture
EDGE = .12  # metres beside the edge of a wall in front that still show that wall
EAVES = .25  # metres that the upper part of a wall stands out over its foot at most: it hides the ceiling
OUT = .7  # metres that a cabinet stands out of its wall at most
AWAY = 1.  # metres from a wall: what is further away hides it, also when the wall was found a little beside its place
LEAN = 1.2  # metres beside its place that a cabinet is seen on its wall at most: seen flatter it hides the wall
LOW = .12  # metres above the floor or under the ceiling: what is further away stands there
TALL = .6  # metres under the ceiling: a cabinet that ends there hides it
AROUND = .06  # metres around such a thing that still show it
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


def _cut(photo, cam, depth, loop, height, side, taken=False):
    """A side as a picture shows it, where it is seen, and how sharp. What stands in front of it is left out."""
    p, face, own = _points(loop, height, side)
    h, w = photo.shape[:2]
    x, y, z = corners.project(p, cam, w, h)
    eye = corners.opened(cam)[0]
    far = np.linalg.norm(p - eye, axis=-1)
    sharp = max(h / 20.25, w / 36) * cam["lens"] * ((eye - p) @ face) / far ** 2
    edge = 2 * round((EAVES if side == "ceiling" else EDGE) * FINE) + 1
    hidden = nd.maximum_filter(~_open(p, eye, loop, side) & own, edge)
    shown = depth[np.clip(np.nan_to_num(y) / h * len(depth), 0, len(depth) - 1).astype(int), np.clip(np.nan_to_num(x) / w * depth.shape[1], 0, depth.shape[1] - 1).astype(int)]
    moved = (shown / np.maximum(z, .1) - 1)[..., None] * (p - eye)  # from the side to what is seen there
    before = moved @ face > (AWAY if isinstance(side, int) else LOW)
    if isinstance(side, int):
        before |= (moved @ face > LOW) & (np.linalg.norm(moved - (moved @ face)[..., None] * face, axis=-1) > LEAN)
    before |= taken
    hidden |= nd.maximum_filter(before & own, 2 * round(AROUND * FINE) + 1)
    seen = own & ~hidden & (z > .1) & (np.minimum(x, w - x) > RIM * w) & (np.minimum(y, h - y) > RIM * w) & (sharp > BLUNT)
    if seen.any():
        blur = max(0, .4 * float(np.median(sharp[seen])) / FINE - .3)
        photo = nd.gaussian_filter(photo, (blur, blur, 0))
    return sides.sampled(photo, x, y), seen, np.minimum(sharp / FINE, 1) * seen


def _joined(cuts):
    """A side from all pictures that show it: the sharpest first, and each other one where it shows more, in the same light. Where both show it they meet at the column where they differ least."""
    flat, seen, _ = first = max(cuts, key=lambda cut: cut[2].sum())
    for more, there, _ in sorted((cut for cut in cuts if cut is not first), key=lambda cut: -(cut[1] & ~seen).sum()):
        if (there & ~seen).sum() < ENOUGH * FINE ** 2:
            continue
        both = seen & there
        keep = seen.copy()
        if both.mean() > .02:
            more = more * np.clip(np.median(flat[both], 0) / np.maximum(np.median(more[both], 0), 1), .6, 1.6)
            columns = np.flatnonzero(both.mean(0) > .5 * both.mean(0).max())
            apart = nd.gaussian_filter1d((np.abs(flat - more).mean(-1) * both).sum(0)[columns] / both.sum(0)[columns], 3)
            seam = columns[apart.argmin()]
            left = there[:, :seam].sum() - seen[:, :seam].sum() > there[:, seam:].sum() - seen[:, seam:].sum()
            keep[:, :seam] &= ~there[:, :seam] | (not left)
            keep[:, seam:] &= ~there[:, seam:] | bool(left)
        flat, seen = np.where(keep[..., None], flat, more), seen | there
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
    """Where a wall is seen, without the slivers of the next wall and its cabinets at its two ends."""
    strange = nd.binary_dilation(seen & (np.abs(flat - rows).max(-1) > PLAIN), iterations=3)
    parts, _ = nd.label(strange)
    foreign = np.zeros(seen.shape, bool)
    for k, (_, across) in enumerate(nd.find_objects(parts), 1):
        if across.stop - across.start < SLIVER * FINE and (across.start < AROUND * FINE or across.stop > seen.shape[1] - AROUND * FINE):
            foreign |= parts == k
    return seen & ~nd.binary_dilation(foreign, iterations=4)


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
    """The draft of the whole room, and whether tiles or beams are seen on its ceiling. views: from corners.seen, the photo first"""
    at, (width, tall) = places(loop, height)
    names = [*order(loop), "ceiling", "floor"]
    with ThreadPoolExecutor() as pool:
        depths = list(pool.map(lambda view: _depth(view[1], view[2], loop, height), views))
        taken = {side: _taken(views, depths, loop, height, side) for side in names[-2:]}
        cuts = dict(zip(names, pool.map(lambda side: _joined([_cut(photo, cam, depth, loop, height, side, taken.get(side, False)) for (photo, cam, _), depth in zip(views, depths)]), names)))
    kind = lined(*cuts["ceiling"])
    rows = {side: _plain(*cuts[side]) for side in names[:-2] if cuts[side][1].any()}
    whole = {}
    for side, (flat, seen) in cuts.items():
        if side in names[:-2]:
            rest = rows.get(side, next(iter(rows.values())))
            most = side in rows and seen.mean() > MOST
            if side in rows:
                seen = _own(flat, seen, rest)
            if most:
                far, near = nd.distance_transform_edt(~seen, return_indices=True)
                rest = np.where((far < NEAR * FINE)[..., None], nd.gaussian_filter(flat[tuple(near)], (4, 4, 0)), rest)
        else:
            seen = nd.binary_erosion(seen & inside(loop, side, seen.shape[1], seen.shape[0]).astype(bool), iterations=round((SHY if side == "ceiling" else EDGE) * FINE))
            even = _tiles(flat, seen) if side == "ceiling" and kind == "grid" else None
            if even is not None:
                flat, seen = even, np.ones(seen.shape, bool)
            rest = sides._beams(flat, seen) if side == "ceiling" and kind else _around(flat, seen, (2,) if side == "ceiling" else (2, .5, .1)) if seen.any() else sides.UNSEEN
            if side == "ceiling" and not kind:
                seen = np.zeros(seen.shape, bool)  # a ceiling without lines is plain
        whole[side] = np.where(seen[..., None], flat, rest)
    grey = float(np.median(np.concatenate([flat[::8, ::8].reshape(-1, 3) for flat in whole.values()]) @ sides.GREY)) / 255
    lift = min(1, math.log(sides.BRIGHT) / math.log(min(max(grey, .01), .99)))
    out = Image.new("RGB", (width, tall), sides.PAPER)
    for side, (x, y, right, low) in at.items():
        w, h = right - x, low - y
        out.paste(sides.image(255 * (np.clip(whole[side], 0, 255) / 255) ** lift).resize((w, h), Image.LANCZOS), (x, y), Image.fromarray(inside(loop, side, w, h)))
    return sides.pixels(out), kind


def tint(picture, loop, height):
    """The colour of the floor on the draft in a word, where it is not that of wood or stone as everybody knows it: a painter would give it that."""
    x, y, right, low = places(loop, height)[0]["floor"]
    there = inside(loop, "floor", right - x, low - y).astype(bool)
    hue, light, much = colorsys.rgb_to_hls(*(np.median(picture[y:low, x:right][there], 0) / 255))
    if much > .04 and not .2 < hue < .92:
        return ""
    name = "grey" if much <= .04 else ("green", "blue", "purple")[int(hue > .47) + int(hue > .72)]
    return ("white" if light > .85 else "black" if light < .15 else "grey") if name == "grey" else f"{name}-grey" if much < .25 else name


def _reach(lines, paper, near):
    """Where a side begins and ends across these lines, which go so many pixels beyond it: up to where there is nothing but paper, or a dim border that was painted around it."""
    far = np.percentile(np.abs(lines - paper).max(-1), 80, axis=1)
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
        top, foot = _reach(some[:, near:-near], paper, near)
        first, last = _reach(some[near:-near].swapaxes(0, 1), paper, near)
        out[side] = x - near + first, y - near + top, x - near + last, y - near + foot
    return out


def closed(painted, box):
    """The painted sides without the gaps, as the room is when it is cut open: its walls as one strip, the ceiling above the far wall and the floor below it. The app knows it too: laidFlat in walls.ts."""
    loop, height = np.array(box["loop"]) / 100, box["h"] / 100
    size, at = places(loop, height)[0], found(painted, loop, height)
    parts = {}
    for side, (x, y, right, low) in at.items():
        flat = Image.fromarray(painted[y + 1:low - 1, x + 1:right - 1].astype(np.uint8))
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
