"""Where the props of a scenario stand: the shape of each one, as its sheet shows it, is put into the room until it covers what the photo shows of it, looks the same and is as far away. Then it stands inside the walls."""
import math
import re
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.optimize import minimize

from . import inside

WIDE, HIGH = 256, 144
STRAIGHT = 45  # degrees. Two corners together show more of a thing
CHANGED = 34  # how much the photo differs from the one without its props where one is
AROUND = .1  # of its size that a thing can be larger than its box
MOST = 24  # words that are looked for
SAME = .6  # two outlines that cover each other this much are of one thing
NEXT = .03  # of the picture: so near is a plant to the workbench it stands on

LONG = 110  # spots that a thing is long when it is compared
AIR = .25  # of its length around it
FAR = .08  # of its length. What is farther out than this is simply out
MAYBE = .25  # how much it counts to cover something that is not known to be another thing
BEHIND = .1  # metres. What is not farther before another thing can be hidden by it
CLOSED = 3  # spots between the points of a thing
LOOK, NEAR, OFF, RELIEF = .8, .3, .3, .5  # how much its colours, its distance and its depth count. OFF: metres
SHEET, FIRST, TURN = .25, .12, 35  # how much it counts to have other proportions than on its sheet, another size than at first, and another turn, in degrees
EVEN, AXIS = .03, 4  # what it is worth to stand straight in the room, and what still is straight
TURNS, TRIED, BEST = 16, 8, 3
THIN = .6  # what fills less of its outline can have a part that is easily missed, as an antenna
LOW = .1  # metres. What is higher does not lie on the floor
NEAR_TOP = .35  # metres between the foot of a thing and the top of what it stands on, as they were measured
SOLID = 3  # what a metre through a wall counts
SOFA = 1.6  # times as wide as deep, or more
AT_WALL, FLAT, LARGE = (-.6, .5), (15, 25), .6  # metres to the wall, degrees and metres of a thing that stands flat against it. The second one: a long thing, as a sofa, that the photo shows in the wall
WORSE = .1  # how much worse it may fit there


def changed(photo, empty):
    """Where the photo shows something that is not in the picture without its props."""
    a, b = (np.asarray(im.convert("RGB").resize((WIDE, HIGH), Image.LANCZOS)).astype(np.float32) for im in (photo, empty))
    return np.abs(a - b).max(-1) > CHANGED


def words_of(name):
    """What to look for in the photo. A workbench with a plant is both."""
    return [part.strip() for part in re.split(r"\bwith\b|\band\b|[,:]", name.lower()) if part.strip()] or [""]


def asked(props):
    return list(dict.fromkeys(word for p in props for word in words_of(p["name"]) if word))[:MOST]


def beside(spot, wide, high):
    """How far each spot of a picture is outside of a box, in sizes of the box."""
    x, y = np.meshgrid((np.arange(wide) + .5) / wide, (np.arange(high) + .5) / high)
    out = lambda at, low, size: np.maximum(0, np.maximum(low - at, at - low - size))
    return np.hypot(out(x, spot[0], spot[2]) * wide / high, out(y, spot[1], spot[3])) / max(spot[2] * wide / high, spot[3], .01)


def shared(a, b):
    return (a & b).sum() / max(1, (a | b).sum())


def labelled(props, masks, wide, high):
    """Which prop each spot of the photo shows: 1 is the first of them, 0 none. props: their names and boxes. masks: what was found for each word."""
    boxes = [beside(p["box"], wide, high) == 0 for p in props]
    words = [words_of(p["name"]) for p in props]
    pairs = sorted(((shared(m, box), k, m) for k, box in enumerate(boxes) for m in masks.get(words[k][0], ())), key=lambda t: -t[0])
    own = {}
    for fits, k, m in pairs:
        if fits and k not in own and all(shared(m, o) < SAME for o in own.values()):
            own[k] = m
    for k, m in list(own.items()):
        for word in words[k][1:]:
            near = nd.binary_dilation(m, iterations=round(NEXT * wide))
            own[k] = np.logical_or.reduce([own[k], *(o for o in masks.get(word, ()) if (o & near).any() and all(shared(o, q) < SAME for q in own.values()))])
    out = np.zeros((high, wide), np.uint8)
    for k in sorted(own, key=lambda k: -own[k].sum()):
        out[own[k]] = k + 1
    return out


def sides_of(shape, surface, look):
    """Each side of a thing: from where it is seen, its points, 1 high, and their colours."""
    points, there = surface
    look = np.asarray(look.resize(there.shape[::-1], Image.BOX)).astype(np.float32)
    there = there & (look[..., 3] > 127)
    n = len(points) // (max(s["row"] for s in shape["sides"]) + 1)
    out = []
    for s in shape["sides"]:
        rows = slice(s["row"] * n, (s["row"] + 1) * n)
        on = there[rows]
        out.append((np.array(s["eye"]) / np.linalg.norm(s["eye"]), STRAIGHT * bool(s.get("straight")), points[rows][on] * (-1 if s.get("mirrored") else 1, 1, 1), look[rows][on][:, :3]))
    return out


def turned(points, turn):
    s, c = math.sin(math.radians(turn)), math.cos(math.radians(turn))
    return np.stack([points[:, 0] * c + points[:, 2] * s, points[:, 1], points[:, 2] * c - points[:, 0] * s], -1)


def corners(place):
    x, z, turn, _, wide, deep = place
    return turned(np.array([(i * wide / 2, 0, j * deep / 2) for i in (-1, 1) for j in (-1, 1)]), turn)[:, [0, 2]] + (x, z)


class Walls:
    """The walls of a room, seen from above: where each one starts, its way, its length, and the way into the room."""
    def __init__(self, box):
        loop = np.array(box.get("loop") or [(box["x"][i], box["z"][j]) for i, j in ((0, 0), (1, 0), (1, 1), (0, 1))]) / 100
        self.axis = box.get("a") or 0
        self.at = turned(np.insert(loop, 1, 0, 1), self.axis)[:, [0, 2]]
        self.way = np.roll(self.at, -1, 0) - self.at
        self.long = np.linalg.norm(self.way, axis=1)
        self.way /= self.long[:, None]
        (x, z), (u, w) = self.at.T, np.roll(self.at, -1, 0).T
        area = (x * w - u * z).sum()
        self.into = np.stack([-self.way[:, 1], self.way[:, 0]], 1) * np.sign(area)

    def out(self, place):
        """How far a corner of a thing is out of the room."""
        far = 0
        for p in corners(place):
            a, b = self.at, np.roll(self.at, -1, 0)
            crossed = (a[:, 1] > p[1]) != (b[:, 1] > p[1])
            if (crossed & (p[0] < a[:, 0] + (p[1] - a[:, 1]) / np.where(crossed, b[:, 1] - a[:, 1], 1) * (b[:, 0] - a[:, 0]))).sum() % 2 == 0:
                along = np.clip(((p - a) * self.way).sum(1), 0, self.long)
                far = max(far, np.linalg.norm(p - a - self.way * along[:, None], axis=1).min())
        return far

    def before(self, place, k):
        """How far a thing is before a wall, how far it is turned away from standing flat against it, and where along it its middle is, 0 to 1."""
        gap = ((corners(place) - self.at[k]) @ self.into[k]).min()
        flat = (place[2] - math.degrees(math.atan2(*self.into[k])) + 45) % 90 - 45
        return gap, flat, (place[:2] - self.at[k]) @ self.way[k] / self.long[k]


class Seen:
    """What the photo shows of one thing, and around it."""
    def __init__(self, photo, own, others, maybe, surface, v):
        high, wide = own.shape
        ys, xs = np.nonzero(own)
        long = max(np.ptp(ys), np.ptp(xs)) + 1
        air = AIR * long
        left, right, upper, lower = max(0, xs.min() - air), min(wide, xs.max() + air), max(0, ys.min() - air), min(high, ys.max() + air)
        k = LONG / long
        self.w, self.h = int((right - left) * k), int((lower - upper) * k)
        self.whole, self.at, self.v = (wide * k, high * k), (left * k, upper * k), v

        def part(a, how=Image.BOX):
            im = a if isinstance(a, Image.Image) else Image.fromarray(a.astype(np.uint8) * 255)
            x, y = im.width / wide, im.height / high
            return np.asarray(im.resize((self.w, self.h), how, (left * x, upper * y, right * x, lower * y)))

        self.own = part(own) > 127
        self.others = part(others) > 90
        self.counts = np.where((part(maybe) > 90) & ~self.others, MAYBE, 1)
        self.photo = nd.gaussian_filter(part(photo.convert("RGB"), Image.LANCZOS).astype(np.float32), (1, 1, 0))
        self.out = np.minimum(nd.distance_transform_edt(~self.own) / LONG / FAR, 1)
        points, there = surface
        far = np.where(there, (points - v[:3]) @ inside.facing(v[3], v[4])[2], np.nan)
        spots = lambda n, at, size, all: ((np.arange(n) + at + .5) / all * size).astype(int).clip(0, size - 1)
        self.far = far[spots(self.h, self.at[1], len(far), self.whole[1])][:, spots(self.w, self.at[0], far.shape[1], self.whole[0])]

    def drawn(self, sides, shape, place, up):
        """How far a thing is in each spot that it covers, and its colours there, from the side of its sheet that the app draws."""
        x, z, turn, tall, wide, deep = place
        size = np.array([wide / shape["wide"], tall, deep / shape["deep"]])
        to = turned(np.array([[self.v[0] - x, self.v[1] - up, self.v[2] - z]]), -turn)[0] / size - (0, .5, 0)
        to /= np.linalg.norm(to)
        _, _, points, colours = min(sides, key=lambda side: math.degrees(math.acos(min(1, side[0] @ to))) + side[1])
        px, py, far = inside.project(turned(points * size, turn) + (x, up, z), self.v, *self.whole)
        px, py = px - self.at[0], py - self.at[1]
        on = (far > .1) & (px >= 0) & (py >= 0) & (px < self.w) & (py < self.h)
        spot = py[on].astype(int) * self.w + px[on].astype(int)
        back = np.argsort(-far[on])
        near, look = np.full(self.w * self.h, np.inf), np.zeros((self.w * self.h, 3), np.float32)
        near[spot[back]], look[spot[back]] = far[on][back], colours[on][back]
        near, look = near.reshape(self.h, self.w), look.reshape(self.h, self.w, 3)
        there = np.isfinite(near)
        gaps = ~there & nd.binary_closing(there, iterations=CLOSED)
        y, x = nd.distance_transform_edt(~there, return_distances=False, return_indices=True)[:, gaps]
        near[gaps], look[gaps] = near[y, x], look[y, x]
        return near, look

    def misfit(self, sides, shape, place, up):
        near, look = self.drawn(sides, shape, place, up)
        on = np.isfinite(near)
        both = on & self.own
        if both.sum() < 20:
            return 9
        hidden = self.others & ~(near < self.far - BEHIND)
        missed = np.minimum(nd.distance_transform_edt(~on)[self.own] / LONG / FAR, 1).sum() + (self.out * self.counts)[on & ~hidden].sum()
        a, b = nd.gaussian_filter(look, (1, 1, 0))[both], self.photo[both]
        even = lambda q: (q - q.mean(0)) / max(12, q.std())
        off = near[both] - self.far[both]
        off = off[np.isfinite(off)]
        depth = 1
        if len(off):
            half = min(place[4:]) / 2
            depth = NEAR * np.minimum(np.abs(off), OFF).mean() / OFF + RELIEF * np.minimum(np.abs(off - np.median(off)), half).mean() / half
        return missed / self.own.sum() + LOOK * np.abs(even(a) - even(b)).mean() / 2 + depth


def starts(shape, own, surface, up, v, axis):
    """A place for every way that a thing can be turned, as large as the photo shows it there."""
    points, there = surface
    seen = points[there & (np.asarray(Image.fromarray(own).resize(there.shape[::-1])))]
    if not len(seen):
        return []
    if shape.get("flat"):
        seen = seen[np.abs(seen[:, 1] - up) < LOW]
        if not len(seen):
            return []
    middle = np.median(seen, 0)
    away = (middle - v[:3])[[0, 2]]
    away /= np.linalg.norm(away)
    across = np.array([away[1], -away[0]])
    broad = np.ptp(np.percentile((seen - v[:3])[:, [0, 2]] @ across, (2, 98)))
    high = max(.08, np.percentile(seen[:, 1], 98) - up)
    if shape.get("flat"):
        high = np.ptp(np.percentile(seen[:, [0, 2]], (2, 98), 0), 0).max() / max(shape["wide"], shape["deep"])
    out = []
    for turn in axis + np.arange(TURNS) * 360 / TURNS:
        r = math.radians(turn)
        front = abs(math.cos(r) * across[0] - math.sin(r) * across[1])
        by = broad / (shape["wide"] * front + shape["deep"] * math.sqrt(max(0, 1 - front ** 2)))
        for tall in {high, by if not shape.get("flat") and shape.get("full", 1) < THIN and high < by < 4 * high else high}:
            wide, deep = tall * shape["wide"], tall * shape["deep"]
            x, z = middle[[0, 2]] + away * (0 if shape.get("flat") else min(wide, deep) / 2)
            out.append(np.array([x, z, turn, tall, wide, deep]))
    return out


def fitted(shape, sides, seen, first, up, walls):
    """x and z of the middle of a thing, which way it is turned, and how tall, wide and deep it is. One that lies flat is as tall as it is long."""
    def cost_from(start, solid=0):
        def cost(p):
            if min(p[3:]) < .04 or max(p[3:]) > 5:
                return 9
            other = lambda a, b: abs(math.log(a / b))
            return (seen.misfit(sides, shape, p, up) + SHEET * (other(p[4] / p[3], shape["wide"]) + other(p[5] / p[3], shape["deep"])) + FIRST * (other(p[4], start[4]) + other(p[5], start[5]))
                    + ((p[2] - start[2]) / TURN) ** 2 + (solid and solid * max(0, walls.out(p) - .01)))
        return cost

    def best(cost, start, steps, tries):
        found = minimize(cost, start, method="Nelder-Mead", options={"initial_simplex": inside.simplex(start, np.array(steps)), "maxfev": tries, "xatol": .003, "fatol": .0008})
        return found.fun, found.x

    steps = lambda p, by=1: np.array([.1, .1, 6, .06 * p[3], .12 * p[4], .2 * p[5]]) * by
    tried = sorted(((cost := cost_from(p), p) for p in first), key=lambda t: t[0](t[1]))[:TRIED]
    near = sorted(((*best(cost, p, steps(p), 260), cost) for cost, p in tried), key=lambda t: t[0])[:BEST]
    found = [best(cost, p, steps(p, .6), 200) for _, p, cost in near]
    off, place = min(found, key=lambda t: t[0] - EVEN * (abs((t[1][2] - walls.axis + 45) % 90 - 45) < AXIS))
    if up or shape.get("flat"):
        return off, place

    tilted = FLAT[0]
    if walls.out(place) > .02:
        tilted = FLAT[bool(place[4] > SOFA * place[5])]
        off, place = best(cost_from(place, SOLID), place, [.2, .2, 4, .06 * place[3], .12 * place[4], .2 * place[5]], 300)
    for k in range(len(walls.at)):
        gap, flat, along = walls.before(place, k)
        if not (AT_WALL[0] < gap < AT_WALL[1] and abs(flat) < tilted and 0 < along < 1 and max(place[4:]) > LARGE):
            continue
        turn, there = place[2] - flat, []
        cost = cost_from(np.array([0, 0, turn, *place[3:]]), SOLID)
        for keep in {.01, max(gap, .01)}:
            def at(q):
                p = np.array([*walls.at[k] + walls.way[k] * q[0], turn, *q[1:]])
                p[:2] += walls.into[k] * (keep - walls.before(p, k)[0])
                return p
            fun, q = best(lambda q: cost(at(q)) if min(q[1:]) > .04 else 9, np.array([(place[:2] - walls.at[k]) @ walls.way[k], *place[3:]]), [.1, .06 * place[3], .12 * place[4], .2 * place[5]], 140)
            there.append((fun - EVEN * (keep == .01), at(q)))
        fun, p = min(there, key=lambda t: t[0])
        if fun < off + WORSE:
            place = p
    return off, place


def carrier(id, props):
    """The prop on which another one stands in the photo."""
    (x, y, w, h), foot = props[id][3], lambda b: b[1] + b[3]
    under = {k: p[3] for k, p in props.items() if k != id and p[4] < LOW and p[3][0] < x + w / 2 < p[3][0] + p[3][2] and y < p[3][1] + .1 * p[3][3] and p[3][1] - .02 < foot(props[id][3]) < p[3][1] + p[3][3] / 2}
    return min(under, key=lambda k: under[k][2] * under[k][3], default=None)


def places(surface, photo, emptied, cam, box, props, labels=None):
    """props: {id: (shape, its surface, its look, its box in the photo, how far above the floor)}. labels: which of them each spot of the photo shows, see labelled.
    What has no outline is looked for in its box, where the photo differs from the one without its props."""
    v = inside.opened(cam)[0]
    walls = Walls(box)
    maybe = changed(photo, emptied)
    if labels is None:
        labels = np.zeros((HIGH, WIDE), np.uint8)
    high, wide = labels.shape
    differs = np.asarray(Image.fromarray(maybe).resize((wide, high)))
    away = np.array([np.where((near := beside(p[3], wide, high)) > 0, near + 1, p[3][2] * p[3][3]) for p in props.values()])  # of all the boxes around a spot the smallest
    own = {}
    for k, (id, near) in enumerate(zip(props, away)):
        own[id] = labels == k + 1
        if not own[id].any():
            own[id] = (labels == 0) & differs & (near < 1 + AROUND) & (near <= away.min(0))

    def find(id, up):
        shape, points, look, _, _ = props[id]
        others = np.logical_or.reduce([np.zeros_like(own[id]), *(m for k, m in own.items() if k != id)])
        first = starts(shape, own[id], surface, up, v, walls.axis) if own[id].any() else []
        return first and fitted(shape, sides_of(shape, points, look), Seen(photo, own[id], others, maybe, surface, v), first, up, walls)

    with ThreadPoolExecutor() as pool:
        on = {id: carrier(id, props) for id in props}
        up = {id: props[id][4] for id in props}
        low = [id for id in props if not on[id]]
        found = dict(zip(low, pool.map(lambda id: find(id, up[id]), low)))
        raised = [id for id in props if on[id]]
        for id in raised:
            top = found.get(on[id]) and found[on[id]][1][3]
            if top and abs(top - up[id]) < NEAR_TOP:
                up[id] = float(top)
        found.update(zip(raised, pool.map(lambda id: find(id, up[id]), raised)))
    out = {}
    for id, seen in found.items():
        if seen:
            off, (x, z, turn, tall, wide, deep) = seen
            out[id] = {"x": round(float(x), 3), "y": round(up[id], 3), "z": round(float(z), 3), "t": round(turn) % 360, "h": round(float(tall), 3), "form": [round(float(wide / tall), 3), round(float(deep / tall), 3)], "off": round(float(off), 3)}
    return out
