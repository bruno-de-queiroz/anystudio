"""The shape of a prop: what the depth model sees in the views of its sheet, set into the block that the prop fills. Its height is 1."""
import io

import numpy as np
from PIL import Image
from scipy import ndimage as nd

PAGE = 1024  # the picture of one view for the depth model
AIR = 1.35  # the page is so much larger than the thing
LEAK = 9  # pixels
DARK = 128
FAINT = .008  # of the sheet
CELLS = 192  # points of a view, from side to side
GRID = 48
LEVELS = 16  # heights at which the edges of a view are compared
APART = .25  # how much worse than the other a corner can fit on a sheet that shows one and the same thing
FRONT, SIDE, BACK = 0, 1, 2
CORNERS = (4, 5)
MOVES = [(y, p, s) for y in (-1, 0, 1) for p in (-1, 0, 1) for s in (-1, 0, 1) if y or p or s]


def ground(a):
    """Where the plain background of a sheet is. A soft shadow on it belongs to it."""
    plain = np.median(np.concatenate([a[1], a[-2]]), 0)
    off = np.abs(a - plain).max(2)
    tint = np.abs((a - a.mean(2, keepdims=True)) - (plain - plain.mean())).max(2)
    steps = np.max([np.abs(np.diff(a, axis=i, append=a[-1:] if i == 0 else a[:, -1:])).max(2) for i in (0, 1)], 0)
    plainly = (off < 12) | (off < 70) & (tint < 10) & (steps < 7)
    if plain.mean() < DARK:
        plainly |= (off < 45) & (tint < 15)  # a white thing is far from dark paper, so that neither shadows nor grain have to be told from it
    zones, _ = nd.label(nd.binary_erosion(plainly, iterations=LEAK, border_value=1))  # a white thing has gaps in its outline
    edge = np.unique(np.concatenate([zones[0], zones[-1], zones[:, 0], zones[:, -1]]))
    holes, n = nd.label(nd.binary_opening((off < 9) & (tint < 4), iterations=2))  # what is seen through a thing
    return nd.binary_dilation(np.isin(zones, edge[edge > 0]), iterations=LEAK + 1, mask=plainly) | (holes > 0)


def views(picture):
    """The things on a sheet as their boxes and outlines: the upper row from left to right, then the lower one."""
    a = np.asarray(picture.convert("RGB")).astype(np.float32)
    seen = nd.binary_opening(~ground(a))
    zones, n = nd.label(nd.binary_dilation(seen, iterations=4))
    found, faint = [], []
    for k, (rows, columns) in enumerate(nd.find_objects(zones), 1):
        own = seen[rows, columns] & (zones[rows, columns] == k)
        if own.size > FAINT * seen.size and own.sum() < .003 * seen.size:
            whole = np.zeros_like(seen)
            whole[rows, columns] = True
            faint.append(((columns.start, rows.start, columns.stop, rows.stop), whole))
        elif own.sum() > .003 * seen.size:
            ys, xs = np.flatnonzero(own.any(1)), np.flatnonzero(own.any(0))
            box = columns.start + xs[0], rows.start + ys[0], columns.start + xs[-1] + 1, rows.start + ys[-1] + 1
            whole = np.zeros_like(seen)
            whole[rows, columns] = own
            found.append((box, whole))
    if len(found) == 1:
        return found  # a thing that lies flat, from above
    found += sorted(faint, key=lambda v: -v[1].sum())[:6 - len(found)] if len(found) < 6 else []  # a white side on white paper is only its edges
    return sorted(found, key=lambda v: (v[0][1] + v[0][3] > len(a), v[0][0]))


def page_of(box):
    """The square around a view: its left and upper end, and how large it is."""
    x0, y0, x1, y1 = box
    size = max(x1 - x0, y1 - y0) * AIR
    return (x0 + x1 - size) / 2, (y0 + y1 - size) / 2, size


def cut(picture):
    """Every view alone in the middle of a page. The whole sheet when it shows nothing."""
    a = np.asarray(picture.convert("RGB"))
    out = []
    for box, own in views(picture):
        near = nd.binary_dilation(own, iterations=12)
        alone = np.where(near[..., None], a, np.median(a[1], 0)).astype(np.uint8)
        x, y, size = page_of(box)
        out.append(Image.fromarray(alone).transform((PAGE, PAGE), Image.AFFINE, (size / PAGE, 0, x, 0, size / PAGE, y), Image.BICUBIC, fillcolor=tuple(int(v) for v in np.median(a[1], 0))))
    return out or [picture]


def turned(yaw, pitch):
    c, s, d, t = np.cos(np.radians(yaw)), np.sin(np.radians(yaw)), np.cos(np.radians(pitch)), np.sin(np.radians(pitch))
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]) @ np.array([[1, 0, 0], [0, d, t], [0, -t, d]])


def ends(p):
    low, high = np.percentile(p, (.4, 99.6), axis=0)
    return low, np.maximum(high, low + 1e-4)  # a view from straight ahead can be flat


class Side:
    """A view: its points as the camera has them (x to the right, y up, z to the camera), and which of them are the thing."""
    def __init__(self, points, own):
        self.own = own
        inner = nd.binary_erosion(own, iterations=2)
        core = inner if inner.sum() > 400 else own
        depth = -points[..., 2]
        far, near = nd.distance_transform_edt(~core, return_indices=True)
        depth = np.where(far < 10, depth[near[0], near[1]], depth)  # the depth model mixes the thing and the ground at an outline
        self.points = points * (depth / -points[..., 2])[..., None]
        some = np.random.default_rng(0)
        pick = lambda a, n: a[some.choice(len(a), min(n, len(a)), replace=False)]
        self.some = pick(self.points[core], 2500)
        soft = nd.gaussian_filter(self.points, (3, 3, 0))
        across, down = np.roll(soft, -4, 1) - np.roll(soft, 4, 1), np.roll(soft, -4, 0) - np.roll(soft, 4, 0)
        up = np.cross(across, down)[nd.binary_erosion(own, iterations=9)]
        self.faces = pick(up / np.maximum(np.linalg.norm(up, axis=1, keepdims=True), 1e-9), 1500) if len(up) else np.zeros((0, 3))


def outline(own, mirrored=False):
    """The outline of a view in a small square, how far each spot is outside of it, and how wide the view is for its height."""
    ys, xs = np.flatnonzero(own.any(1)), np.flatnonzero(own.any(0))
    m = own[ys[0]:ys[-1] + 1, xs[0]:xs[-1] + 1][:, ::-1 if mirrored else 1]
    h, w = m.shape
    at = (np.arange(GRID) + .5) / GRID
    return nd.distance_transform_edt(~m[(at * h).astype(int)][:, (at * w).astype(int)]) / GRID, w / h


def edges(off):
    """Where an outline begins from the left and from the right at every height, from the floor up."""
    own = (off == 0)[::-1].reshape(LEVELS, -1, GRID).any(1)
    first = lambda a: np.where(a.any(1), a.argmax(1) / GRID, np.nan)
    return first(own), 1 - first(own[:, ::-1])


def short(points, yaw, front, flank):
    """How far the two edges that a corner shows are from where the front and the side have them, at every height. The points fill 0 to 1."""
    level = (points[:, 1] * LEVELS).astype(int)
    left, right = edges(front[0])
    near = 1 - edges(flank[0])[0]
    off = []
    for along, edge in ((points[:, 2], near), (points[:, 0], right) if yaw > 0 else (1 - points[:, 0], 1 - left)):
        most = np.full(LEVELS, -1.)
        np.maximum.at(most, level, along)
        off.append(np.abs(most - edge)[most >= 0])
    off = np.concatenate(off)
    return np.minimum(off[np.isfinite(off)], .15).mean()


def misfit(side, found, front, flank, every=1):
    """How badly a view fits that is seen from there: its size, its outline from the front and from the side, and its faces, which mostly are at right angles."""
    yaw, pitch, stretch = found
    turn, points = turned(yaw, pitch).T, side.some[::every] * (1, 1, stretch)
    points = points @ turn
    low, high = ends(points)
    points = ((points - low) / (high - low)).clip(0, .9999)
    i = (points * GRID).astype(int)
    size = np.log(high - low) - np.log((front[1], 1, flank[1]))
    out = 2 * ((size - size.mean()) ** 2).sum()
    out += 4 * (front[0][GRID - 1 - i[:, 1], i[:, 0]].mean() + flank[0][GRID - 1 - i[:, 1], GRID - 1 - i[:, 2]].mean())
    if 0 < abs(yaw) < 90:
        out += 3 * short(points, yaw, front, flank)
    faces = side.faces[::every] / (1, 1, stretch)
    if len(faces):
        out += 2 * (np.abs(faces / np.linalg.norm(faces, axis=1, keepdims=True) @ turn).sum(1).mean() - 1)
    return out


def search(cost, starts, steps, allowed):
    best = min(((cost(s), s) for s in starts), key=lambda b: b[0])
    for step in steps:
        for _ in range(6):
            was = best
            for y, p, s in MOVES:
                to = was[1][0] + y * step, was[1][1] + p * step, was[1][2] * (1 + .03 * step * s)
                if allowed(to):
                    best = min(best, (cost(to), to), key=lambda b: b[0])
            if best is was:
                break
    return best


def back_of(sides):
    """Which view is the back: the one that is the front mirrored. None when both show a side."""
    front, wide = outline(sides[FRONT].own)
    off = {}
    for view in (SIDE, BACK):
        own, w = outline(sides[view].own, True)
        off[view] = ((own > 0) != (front > 0)).mean() + abs(np.log(w / wide))
    view = min(off, key=off.get)
    return view if off[view] < .2 else None


def aligned(sides):
    """From where each view is seen: {view: (yaw, pitch, stretch of its depth)}, the outlines of the front and the side, and which view the side is. The model that paints
    the sheet mixes up the side and the back, and the ways a side can face, so that all are tried. Both corners are seen from the same height."""
    front = outline(sides[FRONT].own)
    corner = lambda f: 15 <= abs(f[0]) <= 75 and 0 <= f[1] <= 60 and .5 < f[2] < 2
    starts = [(y, p, s) for y in (-65, -50, -35, -22, 22, 35, 50, 65) for p in (8, 20, 32, 44) for s in (.75, 1, 1.35)]
    tried, back = [], back_of(sides)
    for view in {SIDE, BACK} - {back}:
        for mirrored in (False, True):
            flank = outline(sides[view].own, mirrored)
            both = lambda f: misfit(sides[4], f, front, flank, 5) + misfit(sides[5], (-f[0], *f[1:]), front, flank, 5)
            tried.append((*search(both, starts, (4,), corner), view, mirrored, flank))
    _, (yaw, pitch, stretch), view, mirrored, flank = min(tried, key=lambda t: t[0])
    out = {}
    for i, way in zip(CORNERS, (yaw, -yaw)):
        out[i] = search(lambda f: misfit(sides[i], f, front, flank), [(way, pitch, stretch)], (3, 1, .33), lambda f: corner(f) and abs(f[0] - way) < 8)[1]
    straight = [(FRONT, 0), (view, -90 if mirrored else 90)]
    if back:
        straight.append((back, 180))
    for i, way in straight:
        out[i] = way, search(lambda f: misfit(sides[i], f, front, flank), [(way, p, 1.1) for p in (0, 4, 8)], (2, .6), lambda f: abs(f[0] - way) < 1 and -4 < f[1] < 14 and f[2] == 1.1)[1][1], 1.1
    return out, front, flank, view


def set_down(side, found, size, straight):
    """The points of a view in the block of the thing, which is so wide, high and deep: x across, y up from the floor, z to its front. A straight view has only
    the face that it shows, so that face is set on the block."""
    turn = turned(*found[:2])
    points = side.points * (1, 1, found[2]) @ turn.T
    low, high = ends(side.some * (1, 1, found[2]) @ turn.T)
    eye, by, middle = turn[:, 2], np.array(size) / (high - low), (low + high) / 2
    if straight:
        away = int(np.argmax(np.abs(eye * (1, 0, 1))))
        by[away] = by[1]
        middle[away] = (high if eye[away] > 0 else low)[away] - np.sign(eye[away]) * size[away] / 2 / by[away]
    middle[1] = low[1]
    return (points - middle) * by, eye


def swapped(points, front):
    """Whether a corner shows the thing mirrored: seen from the front, its points fill the mirrored outline and not the outline."""
    x, y = ((points[:, 0] / front[1] + .5) * GRID).clip(0, GRID - 1).astype(int), ((1 - points[:, 1]) * GRID).clip(0, GRID - 1).astype(int)
    own, there = np.zeros((GRID, GRID), bool), front[0] == 0
    own[y, x] = True
    same = lambda a: (a & there).sum() / (a | there).sum()
    return same(own[:, ::-1]) > same(own) + .2


def packed(points, seen):
    """x, y and z side by side, each in 1/1000 + 32768 (red: high byte, green: low byte), blue: 255 where there is something."""
    v = np.concatenate([points[..., k] for k in range(3)], 1)
    v = np.where(np.tile(seen, 3), np.clip((v * 1000).round() + 32768, 0, 65535), 0).astype(np.uint16)
    return np.stack([v >> 8, v & 255, np.tile(seen, 3) * 255], -1).astype(np.uint8)


def png(a):
    out = io.BytesIO()
    Image.fromarray(a).save(out, "PNG")
    return out.getvalue()


def skin(a, own):
    """How a view looks. Its colour goes on beyond its outline, or the ground would shine through."""
    _, near = nd.distance_transform_edt(~nd.binary_erosion(own, iterations=3), return_indices=True)
    return Image.fromarray(np.dstack([a[near[0], near[1]], own * np.uint8(255)]))


def lying(a, box, own):
    """The shape of a thing that lies flat, from its view from straight above: 1 from its upper to its lower end."""
    x0, y0, x1, y1 = box
    wide = (x1 - x0) / (y1 - y0)
    x, z = np.meshgrid((np.arange(CELLS) / (CELLS - 1) - .5) * wide, np.arange(CELLS) / (CELLS - 1) - .5)
    look = skin(a, own).crop(box)
    look.thumbnail((768, 768), Image.LANCZOS)
    out = {"wide": round(wide, 3), "deep": 1, "full": round(float(own[y0:y1, x0:x1].mean()), 3), "flat": True, "sides": [{"row": 0, "eye": [0, 1, 0]}]}
    return out, png(packed(np.stack([x, np.zeros_like(x), z], -1), np.ones(x.shape, bool))), png(np.asarray(look))


def made(picture, points):
    """The shape of a prop: how wide and deep it is, how much of its outline from the front it fills, from where each of its sides is seen, and two pictures
    with the sides one below the other: where each point is, and how it looks. A weak sheet does not show the same thing in every view, or not all of it.
    One that has not six views has no shape at all."""
    a = np.asarray(picture.convert("RGB"))
    found = views(picture)
    if len(found) == 1:
        return lying(a, *found[0])
    if len(found) != 6:
        return {"weak": True}, None, None
    of_page = lambda box, own: nd.map_coordinates(own.astype(np.float32), np.mgrid[:PAGE, :PAGE] * page_of(box)[2] / PAGE + np.array(page_of(box)[1::-1])[:, None, None], order=1) > .5
    sides = {i: Side(points[i] * (1, -1, -1), of_page(*found[i])) for i in (0, 1, 2, 4, 5)}
    ways, front, flank, view = aligned(sides)
    size = front[1], 1, flank[1]
    room = max(max(b[2] - b[0], b[3] - b[1]) for b, _ in found) * 1.04
    look_wide = min(768, round(room))
    out, shapes, looks = [], [], []
    off = [misfit(sides[i], ways[i], front, flank) for i in CORNERS]
    weak = abs(off[0] - off[1]) > APART or any(min(x0, y0, a.shape[1] - x1, a.shape[0] - y1) < 2 for (x0, y0, x1, y1), _ in found)
    for i, way in ways.items():
        placed, eye = set_down(sides[i], way, size, i not in CORNERS)
        if i in CORNERS and swapped(placed[sides[i].own], front):
            weak = True
            continue
        row = len(shapes)
        (x0, y0, x1, y1), own = found[i]
        left, top = (x0 + x1 - room) / 2, (y0 + y1 - room) / 2
        px, py, ps = page_of(found[i][0])
        at = np.linspace(0, room, CELLS)
        xs, ys = (((at + o - p) * PAGE / ps).round().astype(int).clip(0, PAGE - 1) for o, p in ((left, px), (top, py)))
        wide = nd.binary_dilation(sides[i].own, iterations=round(room / CELLS * PAGE / ps) + 2)
        shapes.append(packed(placed[ys][:, xs], wide[ys][:, xs]))
        looks.append(np.asarray(skin(a, own).transform((look_wide, look_wide), Image.AFFINE, (room / look_wide, 0, left, 0, room / look_wide, top), Image.BILINEAR)))
        out.append({"row": row, "eye": [round(float(v), 3) for v in eye], **({"straight": True} if i not in CORNERS else {})})
        if i == view:
            out.append({**out[-1], "eye": [-out[-1]["eye"][0], *out[-1]["eye"][1:]], "mirrored": True})
    (x0, y0, x1, y1), own = found[FRONT]
    about = {"wide": round(size[0], 3), "deep": round(size[2], 3), "full": round(float(own[y0:y1, x0:x1].mean()), 3), "sides": out, **({"weak": True} if weak else {})}
    return about, png(np.concatenate(shapes)), png(np.concatenate(looks))
