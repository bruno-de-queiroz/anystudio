"""The shape of a room with any number of walls. Its corners are found in its pictures; only how wide, how deep and how high it is has to be known.
Metres; x to the right and z towards us on the plan, y up."""
import math

import numpy as np
from PIL import Image
from scipy import ndimage as nd

from . import inside

DEEP = 1.6  # how much further the end of a floor is than its start, to tell from it how distances are bent
WALL = 1  # square metres that make a wall
DEPTH = .9  # metres from the outer walls that a cabinet and what was measured wrong of it take at most
NOOK = .75  # metres: a step that is not deeper is a cabinet or a niche, not the shape of the room
SAME = .4  # metres: walls that are nearer to each other are one wall
BLUR = .04  # of its distance from the camera that a wall is measured wrong
FREE = .35  # of a part of the room that the cameras look across
SHOWN = .15  # of the walls around a part outside of the room that a view shows
VIEW = 800  # pixels that a picture is wide while the lines of the room are looked for in it
FAINT = 6  # how strong the edge of a wall in a picture has to be: a stronger one counts as much
TURN = 20  # degrees that a room is turned while its walls are moved by a metre
WORTH = .01  # part of the lines that every degree has to bring on their edges
SPREAD = 1.5  # degrees that the walls of a picture are measured differently
MISTAKE = 12  # degrees that a room is turned wrong at most
STARTS = -2, 0, 2  # degrees that the room may be turned from the direction of its walls
ROUGH = (3, ((.24, .04),)),  # how blurred the pictures are, how far the walls are moved, in which steps
FINE = (3, ((.12, .02),)), (1.2, ((.06, .01), (.02, .005)))
HOLD = .1, .15  # how much a shape loses whose corners are so many metres from where they were measured


def within(cam, box):
    """A camera as the box of its room has it, which may be turned."""
    a = box.get("a") or 0
    s, c = math.sin(math.radians(a)), math.cos(math.radians(a))
    x, z = cam.get("tx") or 0, cam.get("tz") or 0
    return {**cam, "yaw": cam["yaw"] - a, "tx": x * c - z * s, "tz": x * s + z * c}


def opened(cam):
    """The eye of a camera, its directions and its lens."""
    v = inside.opened(cam)[0]
    return v[:3], inside.facing(v[3], v[4]), math.exp(v[5])


def project(points, cam, w, h):
    return inside.project(points, inside.opened(cam)[0], w, h)


def seen(photo, points, cam):
    """A picture of a room, its camera, and what MoGe measured in it as points of the room."""
    step = max(1, points.shape[1] // 768)
    points = placed(points[::step, ::step], cam)
    step = max(1, points.shape[1] // 256)
    return photo, cam, points[::step, ::step]


def placed(points, cam):
    """The points that were measured in a picture, in the room: as large as the height of its camera over the floor says. A picture without a floor stays as large as it was measured."""
    eye, base, _ = opened(cam)
    p = points * [1, -1, 1] @ base
    low = p[len(p) // 2:, :, 1]
    low = low[np.isfinite(low) & (low < -.2)]
    with np.errstate(all="ignore"):
        if (normals(p)[..., 1] > .9).mean() < .01:
            return p + eye
    count, edges = np.histogram(low, np.arange(low.min() - .05, .06, .05))
    wide = np.convolve(count, np.ones(3), "same")
    at = np.flatnonzero(wide >= .4 * wide.max())[0]
    at += np.argmax(count[at:at + 4])
    floor = np.median(low[np.abs(low - edges[at:at + 2].mean()) < .075])
    return _standing(_level(p * (eye[1] / -floor) + eye, eye), eye)


def _level(points, eye, high=0):
    """The points moved along their rays so that the floor, or a ceiling so many metres high, is level. How far away each spot of it is follows from the height of the camera, and everything else moves along."""
    way = points - eye
    far = np.linalg.norm(way, axis=-1)
    with np.errstate(all="ignore"):
        true = far * (high - eye[1]) / way[..., 1]
        flat = (normals(points)[..., 1] * (-1 if high else 1) > .9) & (np.abs(points[..., 1] - high) < .12 * far) & (true > 0)
    seen, true = far[flat], true[flat]
    if len(seen) < .01 * far.size:
        return points
    into = np.digitize(seen, np.percentile(seen, np.linspace(0, 100, 21)))
    pairs = np.array([(1 / np.median(seen[into == k]), 1 / np.median(true[into == k])) for k in range(1, 21)])
    b, a = np.polyfit(*pairs.T, 1, w=1 / pairs[:, 1]) if pairs[0, 1] > DEEP * pairs[-1, 1] else (np.median(pairs[:, 1] / pairs[:, 0]), 0)
    return eye + way * (1 / np.maximum(a + b / far, .5 / far) / far)[..., None]


def _standing(points, eye):
    """The points with everything that stands on the floor where the picture shows its foot."""
    way = points - eye
    with np.errstate(all="ignore"):
        up = nd.gaussian_filter(np.nan_to_num(normals(points)[..., 1]), 1)
        foot = np.linalg.norm(way[..., [0, 2]], axis=-1) * eye[1] / -way[..., 1]
    flat = np.linalg.norm(way[..., [0, 2]], axis=-1)
    floor = (up > .7) & (np.abs(points[..., 1]) < .3) & (way[..., 1] < 0)
    height, width = floor.shape
    row, more = np.zeros(width, int), np.full(width, np.nan)
    high = height // 60
    upright = nd.uniform_filter1d((np.abs(up) < .3).astype(np.float32), 2 * high, axis=0) > .8
    for x in range(width):
        rows = np.flatnonzero(floor[3 * high:, x] & ~floor[3 * high - 1:-1, x] & upright[high:-2 * high, x]) + 3 * high
        if len(rows):
            row[x] = rows[-1]
            more[x] = foot[rows[-1] - 1, x] / np.median(flat[rows[-1] - 3 * high:rows[-1] - high, x])
    known = np.flatnonzero((more > .85) & (more < 1.18))
    if len(known) < .1 * width:
        return points
    more = nd.median_filter(np.interp(np.arange(width), known, more[known]), width // 24, mode="nearest")
    above = np.arange(height)[:, None] < row
    points = np.where(above[..., None], eye + way * more[:, None], points)

    way = points - eye
    flat = np.linalg.norm(way[..., [0, 2]], axis=-1)
    ceiling = up < -.7
    tops = []
    for x in known:
        rows = np.flatnonzero(ceiling[:-3 * high, x] & ~ceiling[1:1 - 3 * high, x] & upright[2 * high:-high, x])
        if len(rows) and rows[0] + 3 * high < row[x]:
            tops.append(way[rows[0] + 1, x, 1] / flat[rows[0] + 1, x] * np.median(flat[rows[0] + high:rows[0] + 3 * high, x]))
    if len(tops) < .1 * width:
        return points
    return _under(points, eye, np.median(tops) + eye[1])


def _under(points, eye, high):
    """The points with the ceiling exactly so high."""
    way = points - eye
    with np.errstate(all="ignore"):
        more = (high - eye[1]) / way[..., 1]
        ceiling = nd.gaussian_filter(np.nan_to_num(normals(points)[..., 1]), 1) < -.7
    return np.where((ceiling & (np.abs(more - 1) < .25))[..., None], eye + way * more[..., None], points)


def normals(points):
    n = np.cross(np.gradient(points, axis=0), np.gradient(points, axis=1))
    return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)


def sized(views, height):
    """The views with the ceiling where it is. How high the camera of the photo stood was only measured: how far it is from the floor to the ceiling tells it better. One that shows no floor is as large as the height of the ceiling says."""
    out = []
    for n, (photo, cam, points) in enumerate(views):
        eye = opened(cam)[0]
        with np.errstate(all="ignore"):
            up = normals(points)[..., 1]
        floor, top = (up > .9).mean() > .01, points[..., 1][up < -.9]
        if len(top) > .02 * up.size and not floor:
            points = _level(eye + (points - eye) * (height - eye[1]) / (np.median(top) - eye[1]), eye, height)
        elif len(top) > .02 * up.size and not n:
            more = height / np.median(top)
            cam = {**cam, "ty": cam.get("ty", .95) + eye[1] * (more - 1)}
            points = points * more + [eye[0] * (1 - more), 0, eye[2] * (1 - more)]
            eye = opened(cam)[0]
        out.append((photo, cam, _under(points, eye, height)))
    return out


def walls(loop):
    """Each wall as its left and its right end, and the way into the room."""
    for a, b in zip(np.asarray(loop, float), np.roll(np.asarray(loop, float), -1, 0)):
        long = np.linalg.norm(b - a)
        yield a, b, long, np.array([a[1] - b[1], b[0] - a[0]]) / long


def _upright(views, height):
    """All that was measured of walls: x, z, the way it looks, its size in square metres and how far it is from the camera."""
    out = []
    for _, cam, p in views:
        eye, _, lens = opened(cam)
        way = p - eye
        with np.errstate(all="ignore"):
            n = normals(p)
            far = np.linalg.norm(way, axis=-1)
            onto = np.abs((n * way).sum(-1)) / far
            size = far ** 2 / (max(p.shape[0] / 20.25, p.shape[1] / 36) * lens) ** 2 / onto
            on = (np.abs(n[..., 1]) < .3) & (p[..., 1] > .3) & (p[..., 1] < height - .1) & (onto > .1)
        out.append(np.concatenate([p[on][:, [0, 2]], n[on][:, [0, 2]], np.minimum(size[on], .01)[:, None], far[on][:, None]], 1))
    return np.concatenate(out)


def _across(views, low, high):
    """Where the cameras look across the floor, in squares of 10 cm, and the points of the floor."""
    clear, spots = np.zeros(np.ceil((high - low) * 10).astype(int) + 1, bool), []
    for _, cam, p in views:
        eye = opened(cam)[0][[0, 2]]
        with np.errstate(all="ignore"):
            floor = p[(np.abs(p[..., 1]) < .08) & (normals(p)[..., 1] > .8)][:, [0, 2]]
        for part in np.linspace(0, 1, 80):
            at = ((eye + (floor - eye) * part - low) * 10).astype(int)
            at = at[((at >= 0) & (at < clear.shape)).all(1)]
            clear[tuple(at.T)] = True
        spots.append(floor)
    return clear, np.concatenate(spots)


def _along(seen, axis, edges):
    """How many square metres of wall were measured in each step along an axis, spread as far as each may be wrong."""
    step, out = edges[1] - edges[0], 0
    for far in range(8):
        on = np.minimum(seen[:, 5], 7.5).astype(int) == far
        out = out + nd.gaussian_filter1d(np.histogram(seen[on, axis], edges, weights=seen[on, 4])[0], max(.06, BLUR * (far + .5)) / step)
    return out


def _laid(seen, eyes, axis, long):
    """Where a room that is so long begins, so that most of what was measured of its two ends lies on them, and little outside."""
    first, last = eyes.max() + .1 - long, eyes.min() - .1
    edges = np.arange(first - 2, last + long + 2, .02)
    left, right, every = (_along(seen[on], axis, edges) for on in (seen[:, 2 + axis] > .93, seen[:, 2 + axis] < -.93, slice(None)))
    every = every.cumsum()
    best = None
    for x in np.arange(first, max(last, first) + .02, .02):
        a, b = (int((v - edges[0]) / .02) for v in (x, x + long))
        good = 25 * (left[a] ** .5 + right[b] ** .5) - every[max(a - 8, 0)] - every[-1] + every[min(b + 8, len(every) - 1)]
        if best is None or good > best[0]:
            best = good, float(x)
    return best[1]


def shape_of(views, width, depth, height):
    """The corners of a room that is at most so wide and so deep: what lies behind walls that the views show is cut off."""
    seen, eyes = _upright(views, height), np.array([opened(cam)[0][[0, 2]] for _, cam, _ in views])
    low = np.array([_laid(seen, eyes[:, k], k, long) for k, long in enumerate((width, depth))])
    high = low + (width, depth)
    seen = seen[((seen[:, :2] > low - .4) & (seen[:, :2] < high + .4)).all(1)]
    lines = []
    for axis in (0, 1):
        found = []
        on = np.abs(seen[:, 2 + axis]) > .93
        edges = np.arange(low[axis] + DEPTH, high[axis] - DEPTH, .05)
        count = nd.uniform_filter1d(np.histogram(seen[on, axis], edges, weights=seen[on, 4])[0], 5) * 5
        while count.max() > WALL:
            found.append(float(edges[count.argmax()] + .025))
            count[np.abs(edges[:-1] + .025 - found[-1]) < SAME] = 0
        lines.append([low[axis], *sorted(found), high[axis]])
    clear, floor = _across(views, low, high)
    xs, zs = lines
    cells = np.zeros((len(xs) - 1, len(zs) - 1), bool)
    for i, j in np.ndindex(cells.shape):
        a, b, c, d = (round((v - v0) * 10) for v, v0 in ((xs[i], low[0]), (xs[i + 1], low[0]), (zs[j], low[1]), (zs[j + 1], low[1])))
        cells[i, j] = clear[a:b, c:d].mean() > FREE or ((eyes > (xs[i], zs[j])) & (eyes < (xs[i + 1], zs[j + 1]))).all(1).any()
    parts, many = nd.label(~cells)
    for k in range(1, many + 1):
        if not _walled(parts == k, seen, lines, height):
            cells |= parts == k
    loop = np.array(_steps(_outline(cells, lines)))
    loop = np.where(loop == loop.min(0), low, np.where(loop == loop.max(0), high, loop)).tolist()  # it is as large as it was said to be
    loop = _slanted(loop, seen, np.concatenate([eyes, floor]), height)
    return [[round(float(v), 2) for v in q] for q in loop]


def _edged(photo, blur):
    """How much a picture changes to the right and downwards."""
    return [np.stack([nd.gaussian_filter(photo[..., k], blur, order=way) for k in range(3)], -1) * blur for way in ((0, 1), (1, 0))]


def _corners(planes):
    return np.array([np.linalg.solve(np.array([a[0], b[0]]), [a[1], b[1]]) for a, b in zip(planes[-1:] + planes, planes)])


def _drawn(planes, pictures, height):
    """How much of the lines between the walls, the floor and the ceiling lies on edges of the pictures."""
    loop = _corners(planes)
    sides = list(walls(loop))
    if min(long for _, _, long, _ in sides) < NOOK or min(into @ way for (_, _, _, into), (way, _) in zip(sides, planes)) < .9:
        return 0
    a, b, long, into = (np.array(v) for v in zip(*sides))
    part = ((np.arange(40) + .5) / 40)[:, None]
    foot, n = a[:, None] + (b - a)[:, None] * part, len(sides)
    low = np.stack([foot[..., 0], np.zeros((n, 40)), foot[..., 1]], -1)
    up = np.stack([a[:, None, 0] + 0 * part.T, height * part.T + 0 * a[:, :1], a[:, None, 1] + 0 * part.T], -1)
    points = np.concatenate([low, low + [0, height, 0], up])
    others = ~np.concatenate([np.eye(n, dtype=bool)] * 2 + [np.eye(n, dtype=bool) | np.roll(np.eye(n, dtype=bool), -1, 1)])
    on = every = 0
    for cam, (across, down) in pictures:
        eye = opened(cam)[0][[0, 2]]
        h, w = across.shape[:2]
        x, y, z = project(points, cam, w, h)
        seen = (z > .15) & (np.minimum(x, w - x) > 5) & (np.minimum(y, h - y) > 5)
        way = points[..., [0, 2]] - eye
        before = ((eye - a) * into).sum(1)
        with np.errstate(all="ignore"):
            t = -before / (way @ into.T)
            u = (((eye - a) * (b - a)).sum(1) + way @ (b - a).T * t) / long ** 2
        seen &= ~((t > 0) & (t < .985) & (u > 0) & (u < 1) & (before > 0) & others[:, None]).any(-1)
        right, fall = np.gradient(x, axis=1), np.gradient(y, axis=1)
        far = np.hypot(right, fall) + 1e-9
        at = np.where(seen, y, 0).round().astype(int), np.where(seen, x, 0).round().astype(int)
        edge = np.abs(across[at] * (-fall / far)[..., None] + down[at] * (right / far)[..., None]).max(-1)
        size = np.minimum(far, 40) * seen
        on, every = on + (np.minimum(edge / FAINT, 1) * size).sum(), every + size.sum()
    return on / max(every, VIEW / 2)


def turned(view, degrees):
    """A view in a room that is turned by so many degrees more."""
    photo, cam, points = view
    now = within(cam, {"a": degrees})
    (eye, base, _), (there, ahead, _) = opened(cam), opened(now)
    return photo, now, there + (points - eye) @ base.T @ ahead


def shift(middle, degrees):
    """How much further everything is when a room is turned around this spot and not around the origin."""
    there = within({"yaw": 0, "tx": middle[0], "tz": middle[1]}, {"a": degrees})
    return np.array([middle[0] - there["tx"], middle[1] - there["tz"]])


def about(cam, middle, degrees):
    x, z = shift(middle, degrees)
    now = within(cam, {"a": degrees})
    return {**now, "tx": now["tx"] + x, "tz": now["tz"] + z}


def fitted(loop, views, height, begun, stages):
    """The shape with its walls moved a little until its lines lie on edges of the pictures: (how well they do, the corners, how many degrees the room has to be turned around the cameras for that).
    It stays as wide and as deep. begun: the degrees that it was turned by already. Every one has to be worth it, as the room was measured before."""
    photos = [np.asarray(Image.fromarray(photo.astype(np.uint8)).resize((VIEW, round(VIEW * photo.shape[0] / photo.shape[1])), Image.LANCZOS), np.float32) for photo, _, _ in views]
    first = np.array(loop, float)
    ends = []
    begin = [(into, float(a @ into)) for a, _, _, into in walls(loop)]
    for axis in (0, 1):
        ends.append({k: way for way, at in ((1, first[:, axis].min()), (-1, first[:, axis].max())) for k, (into, d) in enumerate(begin) if into[axis] * way > .99 and abs(d * way - at) < .02})
    middle = np.mean([opened(cam)[0][[0, 2]] for _, cam, _ in views], 0)
    moves = [*ends, *({k: 1} for k in range(len(begin)) if k not in ends[0] | ends[1])]

    def moved(now, move, by):
        planes, turn = now
        return [(into, d + by * move.get(k, 0)) for k, (into, d) in enumerate(planes)], turn

    def slanted(now, k, by):
        planes, turn = now
        corners, (into, _) = _corners(planes), planes[k]
        way = np.array([[math.cos(by), -math.sin(by)], [math.sin(by), math.cos(by)]]) @ into
        return [*planes[:k], (way, float(way @ (corners[k] + corners[(k + 1) % len(planes)]) / 2)), *planes[k + 1:]], turn

    changes = [lambda q, by: (q[0], q[1] + TURN * by)]
    changes += [lambda q, by, move=move: moved(q, move, by) for move in moves]
    changes += [lambda q, by, k=k: slanted(q, k, by / 2) for k, (into, _) in enumerate(begin) if np.abs(into).max() < .98]
    now = begin, 0.
    for blur, steps in stages:
        edges = [_edged(photo, blur) for photo in photos]

        def good(now):
            planes, turn = now
            cams = [about(cam, middle, turn) for _, cam, _ in views]
            return _drawn(planes, list(zip(cams, edges)), height) - HOLD[0] * np.minimum(((_corners(planes) - first) ** 2).sum(1), 1).mean() / HOLD[1] ** 2 - WORTH * abs(begun + turn)

        for reach, step in steps:
            best = good(now)
            for _ in range(3):
                before = best
                for change in changes:
                    tried = [change(now, by) for by in np.arange(-reach, reach + step / 2, step)]
                    much = [good(q) for q in tried]
                    if max(much) > best:
                        best, now = max(much), tried[int(np.argmax(much))]
                if best - before < 1e-4:
                    break
    return best, _corners(now[0]) - shift(middle, now[1]), now[1]


def _walled(part, seen, lines, height):
    """Whether the views show the walls between a part outside of the room and the room."""
    long = much = 0
    for i, j in np.argwhere(part):
        for axis, step in ((0, -1), (0, 1), (1, -1), (1, 1)):
            to = [i, j]
            to[axis] += step
            if 0 <= to[axis] < part.shape[axis] and not part[tuple(to)]:
                at, (a, b) = lines[axis][(i, j)[axis] + (step > 0)], lines[1 - axis][(i, j)[1 - axis]:][:2]
                on = (np.abs(seen[:, axis] - at) < SAME / 2) & (seen[:, 1 - axis] > a) & (seen[:, 1 - axis] < b) & (seen[:, 2 + axis] * step > .8)
                long, much = long + b - a, much + seen[on, 4].sum()
    return much > SHOWN * long * height


def _outline(cells, lines):
    """The corners around the cells of the room, those of the largest part."""
    parts, many = nd.label(cells)
    cells = np.pad(parts == 1 + np.argmax(nd.sum(cells, parts, range(1, many + 1))), 1)
    edge = {}
    for i, j in np.argwhere(cells):
        for on, a, b in ((cells[i, j - 1], (i, j), (i + 1, j)), (cells[i + 1, j], (i + 1, j), (i + 1, j + 1)), (cells[i, j + 1], (i + 1, j + 1), (i, j + 1)), (cells[i - 1, j], (i, j + 1), (i, j))):
            if not on:
                edge[a] = b
    at = start = min(edge)
    loop = [at]
    while (at := edge[at]) != start:
        loop.append(at)
    loop = [q for q, a, b in zip(loop, loop[-1:] + loop, loop[1:] + loop[:1]) if a[0] != b[0] and a[1] != b[1]]
    return [[lines[0][i - 1], lines[1][j - 1]] for i, j in loop]


def _steps(loop):
    """The shape without steps that are only as deep as a cabinet or a niche: the wall behind stays, unless that makes another part of the room too narrow."""
    lengths = lambda q: [float(np.abs(np.subtract(q[(k + 1) % len(q)], q[k])).sum()) for k in range(len(q))]
    while len(loop) > 4 and min(lengths(loop)) < NOOK:
        n, k = len(loop), int(np.argmin(lengths(loop)))
        axis = int(loop[k][0] == loop[(k + 1) % n][0])
        into = list(walls(loop))[k - 1][3][axis]
        ways = []
        for to in sorted((loop[k][axis], loop[(k + 1) % n][axis]), key=lambda v: v * into):
            new = [list(q) for q in loop]
            for corner in (k - 1, k, (k + 1) % n, (k + 2) % n):
                new[corner][axis] = to
            ways.append([q for i, q in enumerate(new) if i not in (k, (k + 1) % n)])
        loop = max(ways, key=lambda q: min(NOOK, *lengths(q)))
    return loop


def _slanted(loop, seen, spots, height):
    """The shape with those corners cut off where the views show a slanted wall. No camera and no floor lies behind one."""
    rest = seen[np.abs(seen[:, 2:4]).max(1) < .97]
    while rest[:, 4].sum() > WALL:
        turn = np.arctan2(rest[:, 3], rest[:, 2])
        count = nd.gaussian_filter1d(np.histogram(turn, 90, (-np.pi, np.pi), weights=rest[:, 4])[0], 1, mode="wrap")
        way = (count.argmax() + .5) * np.pi / 45 - np.pi
        on = np.cos(turn - way) > .97
        into = np.average(rest[on, 2:4], axis=0, weights=rest[on, 4])
        into /= np.linalg.norm(into)
        far = rest[on, :2] @ into
        much = nd.uniform_filter1d(np.histogram(far, np.arange(far.min() - .2, far.max() + .2, .05), weights=rest[on, 4])[0], 4) * 4
        at = far.min() - .2 + .05 * (np.flatnonzero(much > .4 * much.max())[0] + 1.5)
        inside = np.array(loop) @ into - at
        if much.max() > WALL and np.abs(into).max() < .9 and (spots @ into > at - .15).mean() > .98 and (inside < 0).sum() == 1:
            new = []
            for k, (p, d) in enumerate(zip(loop, inside)):
                q, e = loop[(k + 1) % len(loop)], inside[(k + 1) % len(loop)]
                if d >= 0:
                    new.append(p)
                if d * e < 0:
                    new.append((np.array(p) + (np.array(q) - p) * d / (d - e)).tolist())
            if min(w[2] for w in walls(new)) > NOOK:
                loop = new
        rest = rest[~on]
    return loop


def direction(views):
    """How many degrees the room is turned from how it was measured, less than half a quarter: most of its walls stand square to each other. A measure that took it for a box may be a few degrees off."""
    votes = np.zeros(360)
    for _, _, points in views:
        with np.errstate(all="ignore"):
            n = normals(points)
            way = np.degrees(np.arctan2(n[..., 0], n[..., 2]))[np.abs(n[..., 1]) < .2]
        votes += np.histogram(way[np.isfinite(way)] % 90, 360, (0, 90))[0]
    return (float(nd.gaussian_filter1d(votes, SPREAD * 4, mode="wrap").argmax()) / 4 + 45) % 90 - 45


def found(views, width, depth, height):
    """The corners of a room of which only the size is known, as somebody inside sees its walls from left to right, how many degrees the room is turned from how it was measured, and the views in that room."""
    views = sized(views, height)
    square, tries = direction(views), []
    if abs(square) > MISTAKE:
        square = 0
    for begin in STARTS:
        there = [turned(view, square + begin) for view in views]
        good, _, turn = fitted(shape_of(there, width, depth, height), there, height, begin, ROUGH)
        tries.append((good, begin + turn))
    more = max(tries)[1]
    there = [turned(view, square + more) for view in views]
    _, loop, turn = fitted(shape_of(there, width, depth, height), there, height, more, FINE)
    whole = square + more + turn
    return loop, whole, [turned(view, whole) for view in views]
