"""Extract: turn what the local models saw in a picture into names, boxes, blocked figures and a camera."""
import base64
import io
import json
import math
import re

import numpy as np
from PIL import Image

# nose, neck, right shoulder/elbow/wrist, left shoulder/elbow/wrist, right hip/knee/ankle, left hip/knee/ankle (MHR70 numbers)
JOINTS = [0, 69, 6, 8, 41, 5, 7, 62, 10, 12, 14, 9, 11, 13]
FIXED = re.compile(r"\b(windows?|window frames?|walls?|floors?|doors?|doorway|ceiling|beams?|pipes?|stovepipe|chimney|light|sunlight|shadows?)$", re.I)  # part of the place, not props
WHERE = re.compile(r"(,? *\b(sitting|standing|hanging|resting|leaning|lying|stands?|sits?|hangs?|rests?|leans?|lies|placed|mounted|positioned|located|set)|,) +(up +)?(on|onto|against|near|next to|by|beside|in|at|from|under|above|below|behind|in front of)\b.*$", re.I)
ON_TOP = re.compile(r",? *\bwith [\w -]{1,30} on (top|it)\b", re.I)
HAS = r",? *\b(and|with|has|having|holds?|holding|carries|carrying|supports|supporting)\b[^,;.]*\b{}\b[^,;.]*"  # it is a prop of its own, and would be there twice
KINDS = {"person": "Character", "place": "Background", "object": "Prop"}


STATES = (' A name like "Ann / Wet" is Ann in the state Wet: the same person can be there in several states, with other clothes, hair, skin or build. '
          "Take the one that looks most like the person in image 1. List each person only once.")


PROPS = ('Image 1 is an empty place of a film. List the things in it as a JSON array and nothing else. Each item: {"type":"object","name":"short name, at most 4 words",'
         '"look":"what it looks like by itself, at most 30 words: shape, parts, material and colours, and each thing that stands on it or lies in it; not where it is or what is next to it","box":[x1,y1,x2,y2]}. '
         "Box values go from 0 to 1000 across the width and height of image 1, and the box goes around the whole thing. "
         "List at most 12, the large ones first: each piece of furniture and each thing that could be carried out of the place and used as a prop, also what hangs on a wall or stands on another thing. "
         "List each thing once and give each its own name. Do not list or describe what is built in: walls, windows, doors, floor, ceiling, beams, stairs, pipes that lead into a wall or the ceiling. Do not list light, shadows or people.")


WORN = ('Image 1 is a sheet of one person of a film, seen from several sides. List the things this person wears or carries that are no body part as a JSON array and nothing else. Each item: {"type":"object","name":"short name, at most 4 words",'
        '"look":"what it looks like by itself, at most 20 words: shape, parts, material and colours; not who wears it or where","box":[x1,y1,x2,y2]}. '
        "Box values go from 0 to 1000 across the width and height of image 1, and the box goes around the whole thing in the one view where it is seen best. "
        "List at most 8, first what could be taken off and used as a prop: bags, hats, glasses, tools, weapons, jewellery, belts, then clothes and shoes. List each thing once, not once for every view.")


def question(known, people=()):
    """known: [(name, type)] in the order their pictures follow the frame. people: [(name, what they are)] who are in it."""
    ask = ("Image 1 is a frame of a film. List what is in image 1 as a JSON array and nothing else. "
           'Each item: {"type":"person" or "object" or "place","name":"short name, at most 4 words","look":"what it looks like by itself, at most 20 words: shape, parts, material and colours of an object, age, hair and clothes of a person; not where it is, what is next to it or what it does","box":[x1,y1,x2,y2]}. '
           "Box values go from 0 to 1000 across the width and height of image 1. List every person, each once, with the box around the whole body. "
           "List at most 5 objects that matter to the story and could be reused as props, not walls, windows, floors, light, shadows, clothes or body parts. "
           "List exactly one place, the location itself, with the box [0,0,1000,1000]. "
           'After those, add the fixed parts of the place that are clearly seen, at most 8, as {"type":"window" or "door" or "furniture","name":"short name","box":[x1,y1,x2,y2]}: '
           "each whole window with its frame and curtains once, also when it fills most of the image or a person stands in front of it, each door or open doorway, and each big piece of furniture or big thing that stands on the floor or leans on a wall. Do not list light or shadows on the floor. If there are none, add nothing.")
    if known:
        ask += (" The next images show things that already have names: "
                + "; ".join(f'image {i} is "{n}" ({t})' for i, (n, t) in enumerate(known, 2))
                + ". Before you name anything, compare image 1 with these images: hair, face, age and clothes for a person, walls, windows and floor for a place. "
                "The camera and the pose may differ. When it is the same person, place or object, copy that name exactly. Only something that matches none of them gets a new name." + (STATES if any(" / " in n for n, _ in known) else ""))
    if people:
        ask += " These people may be in it: " + ", ".join(f"{n} ({what})" for n, what in people) + ". Use exactly these names for them, each at most once, and leave out who is not there."
    return ask


def raw(text):
    found = re.search(r"\[.*\]", text, re.S)
    items = None
    if found:
        try:
            items = json.loads(found.group())
        except ValueError:
            pass
    if items is None:  # cut off or untidy: keep every complete item
        items = []
        for part in re.findall(r"\{[^{}]*\}", text):
            try:
                items.append(json.loads(part))
            except ValueError:
                continue
    items = items if isinstance(items, list) else []
    # sometimes the fixed parts come as a list inside the place
    return items + [y for x in items if isinstance(x, dict) for v in x.values() if isinstance(v, list) for y in v if isinstance(y, dict)]


def fixed(text):
    """Windows, doors and furniture: [(kind, box, name)], boxes as in read. A big object that nobody holds counts as furniture."""
    out, seen = [], read(text)
    who = [i["b"] for i in seen if i["t"] == "Character"]
    big = [{"type": "furniture", "name": i["n"], "box": [i["b"][0] * 1000, i["b"][1] * 1000, (i["b"][0] + i["b"][2]) * 1000, (i["b"][1] + i["b"][3]) * 1000]} for i in seen
           if i["t"] == "Prop" and i["b"][2] * i["b"][3] > .03 and not any(b[0] < i["b"][0] + i["b"][2] / 2 < b[0] + b[2] and b[1] < i["b"][1] + i["b"][3] / 2 < b[1] + b[3] for b in who)]
    for x in raw(text) + big:
        if not isinstance(x, dict) or x.get("type") not in ("window", "door", "furniture"):
            continue
        try:
            a, b, c, d = (min(1.0, max(0.0, float(v) / 1000)) for v in x["box"])
        except (KeyError, TypeError, ValueError):
            continue
        box = [a, b, c - a, d - b]
        if box[2] > .02 and box[3] > .02 and not any(k == x["type"] and overlap(o, box) > .6 for k, o, _ in out):
            out.append((x["type"], box, str(x.get("name") or "").strip()[:40]))
    return out[:8]


def read(text):
    """The model's answer as a clean list. Boxes are fractions of the picture: x, y, width, height."""
    out, place = [], False
    for x in raw(text):
        if not isinstance(x, dict) or x.get("type") not in KINDS:
            continue
        try:
            a, b, c, d = (min(1.0, max(0.0, float(v) / 1000)) for v in x["box"])
        except (KeyError, TypeError, ValueError):
            if x["type"] != "place":
                continue
            a, b, c, d = 0.0, 0.0, 1.0, 1.0
        if x["type"] == "place":
            if place:
                continue
            place, a, b, c, d = True, 0.0, 0.0, 1.0, 1.0
        if c - a < .01 or d - b < .01:
            continue
        if x["type"] == "object" and FIXED.search(str(x.get("name") or "").strip()):
            continue
        box = [round(a, 4), round(b, 4), round(c - a, 4), round(d - b, 4)]
        if any(o["t"] == KINDS[x["type"]] and overlap(o["b"], box) > .8 for o in out):
            continue
        out.append({"t": KINDS[x["type"]], "n": str(x.get("name") or "").strip()[:60], "look": WHERE.sub("", ON_TOP.sub("", str(x.get("look") or "").strip()))[:160], "b": box})
    for thing in out:
        for other in out:
            last = other["n"].split()[-1:]
            if other["t"] == "Prop" and last and last[0].isalpha() and last[0].lower() not in thing["n"].lower():
                thing["look"] = re.sub(HAS.format(last[0]), "", thing["look"], flags=re.I)
    return out[:12]


def overlap(p, q):
    w = min(p[0] + p[2], q[0] + q[2]) - max(p[0], q[0])
    h = min(p[1] + p[3], q[1] + q[3]) - max(p[1], q[1])
    i = max(0, w) * max(0, h)
    return i / (p[2] * p[3] + q[2] * q[3] - i)


def boxes(items, width, height):
    return [{"x": round(b[0] * width), "y": round(b[1] * height), "width": max(2, round(b[2] * width)), "height": max(2, round(b[3] * height))}
            for b in (i["b"] for i in items if i["t"] == "Character")]


def twins(people, boxes, width, height):
    """Which people got the body of somebody else: two boxes over each other can give the same body twice. It belongs to the box that it fills best.
    people: joints in the picture, boxes: as in read."""
    def fits(k):
        x, y, w, h = boxes[k]
        (a, b), (c, d) = np.min(people[k], 0) / (width, height), np.max(people[k], 0) / (width, height)
        return overlap([x, y, w, h], [a, b, c - a, d - b])

    out = set()
    for i in range(len(people)):
        for k in range(i):
            tall = np.ptp(np.asarray(people[i])[:, 1])
            if np.abs(np.asarray(people[i]) - people[k]).mean() < .1 * tall:
                out.add(min((i, k), key=fits))
    return out


def unit(v):
    return v / max(1e-9, float(np.linalg.norm(v)))


def floor_up(normal):
    """Up direction from the floor's surface (x right, y up, z toward the viewer), or None when no floor is seen."""
    n = np.asarray(normal, np.float32)
    h, w = n.shape[:2]
    n = n[h // 3::4, ::4] * np.array([1, -1, -1], np.float32)
    n = n[np.isfinite(n).all(-1)]
    up = np.array([0, 1, 0], np.float32)
    for limit in (.75, .9, .96, .98):
        near = n[n @ up > limit]
        if len(near) < .03 * max(1, len(n)):
            return None
        up = unit(near.mean(0))
    return up


FLIP = np.array([1., -1., -1.])  # the models' y down, z forward to y up, z toward the viewer
BONES = [(0, 1), (1, 2), (2, 3), (3, 4), (1, 5), (5, 6), (6, 7), (2, 8), (5, 11), (8, 11), (1, 8), (1, 11), (8, 9), (9, 10), (11, 12), (12, 13)]


def floor_height(points, up):
    """How high the ground in front of the camera is, along up; below the camera it is negative. Most of what is seen there lies on it: what lies
    lower, such as the water under a pier, is no floor, and a table top is only one when nothing below it is seen as much."""
    near = points[len(points) // 2:].reshape(-1, 3)
    near = near[np.isfinite(near).all(-1)] * FLIP
    near = near[np.linalg.norm(near, axis=1) < 15] @ up
    near = near[near < -.2]
    if len(near) < 50:
        return None
    count, edges = np.histogram(near, np.arange(near.min() - .05, .06, .05))
    wide = np.convolve(count, np.ones(3), "same")
    at = np.flatnonzero(wide >= .4 * wide.max())[0]
    at += np.argmax(count[at:at + 4])
    return float(np.median(near[np.abs(near - edges[at:at + 2].mean()) < .075]))


def level(points, normal, up):
    """up, straight out of the floor that is seen: over a few metres a degree lifts its far end by the height of a skirting board."""
    step = max(1, points.shape[1] // 320)
    start, p, n = up, *(v[::step, ::step].reshape(-1, 3) * FLIP for v in (points, normal))
    p = p[np.isfinite(p).all(-1) & (np.linalg.norm(p, axis=1) < 15) & (n @ up > .95)]
    for reach in (.12, .06, .04):
        floor = floor_height(points, up)
        on = p[np.abs(p @ up - floor) < reach] if floor is not None else p[:0]
        if len(on) < 200:
            return start
        flat = np.linalg.svd(on - on.mean(0), full_matrices=False)[2][2]
        up = flat * np.sign(flat @ up)
    return up if up @ start > .998 else start


def horizon(points, normal):
    """Up direction of an open place, or None when too little ground is seen. Grass and stones turn their near sides to the camera, so their surface
    leans toward it. The inverse distance of flat ground is a straight function of the place in the picture, and it is 0 at the horizon."""
    h = len(points)
    p, n = (v[h // 3::4, ::4].reshape(-1, 3) for v in (points, normal))
    on = np.isfinite(p).all(-1) & (p[:, 2] > 0) & (n[:, 1] < -.6)
    if on.sum() < .03 * len(p):
        return None
    p = p[on]
    rays, near = p / p[:, 2:], 1 / p[:, 2]
    keep = np.ones(len(p), bool)
    for _ in range(8):
        ground = np.linalg.lstsq(rays[keep], near[keep], rcond=None)[0]
        off = np.abs(rays @ ground - near)
        keep = off <= np.quantile(off, .6)
    return unit(-ground * FLIP) if ground[1] > 0 else None


def camera(people, up, fov_x, aspect=16 / 9, points=None):
    """people: joints 14x3 in camera space, metres; the first decides which way is front. points: the picture's point map.
    Returns the camera, the figures and (base, ground), which turns camera space into set space."""
    seen = up is not None
    up = np.array([0., 1., 0.]) if up is None else np.asarray(up, np.float64)
    people = [np.asarray(p, np.float64) * FLIP for p in people]
    lens = min(18, 10.125 * aspect) / math.tan(math.radians(fov_x) / 2)  # same frame as the app's 3D view
    if people:
        main = people[0]
        left = (main[5] - main[2]) + (main[11] - main[8])
        feet = min(float(p @ up) for p in main) - .06
        # the point the camera looks at: the middle of the picture, as far away as the people are
        middle = np.array([0, 0, -max(.5, -float(np.mean([p[[1, 8, 11], 2].mean() for p in people])))])
    else:  # nobody: what is in the middle of the picture is the centre, and the camera is in front of it
        if points is None:
            return {"lens": round(lens, 1)}, [], None
        h, w = points.shape[:2]
        near = points[h // 3:h - h // 4, w // 3:w - w // 3].reshape(-1, 3)
        near = near[np.isfinite(near).all(-1)]
        if not len(near):
            return {"lens": round(lens, 1)}, [], None
        middle = np.array([0, 0, -min(5., max(1., float(np.median(near[:, 2]))))])
        feet = floor_height(points, up) if seen else None
        feet = float(middle @ up) - 1.2 if feet is None else feet
        left = np.array([1., 0., 0.])
    left = unit(left - up * (left @ up))
    base = np.stack([left, up, np.cross(left, up)])  # camera space to set space
    ground = middle - up * (middle @ up) + up * feet
    figures = [((p - ground) @ base.T).round(3).tolist() for p in people]
    eye = base @ (0 - ground)
    aim = float(middle @ up) - feet  # height of that point above the floor
    flat = math.hypot(eye[0], eye[2])
    pitch = math.degrees(math.atan2((eye[1] - aim) / .75, flat))
    cam = {"yaw": round(math.degrees(math.atan2(eye[0], eye[2])), 1) % 360, "pitch": round(pitch, 1),
           "dist": round(flat / max(.05, math.cos(math.radians(pitch))), 2), "lens": round(max(8, min(300, lens)), 1), "ty": round(aim, 2)}
    return cam, figures, (base, ground)


def far(items, points, up):
    """Gives every thing its distance along the view as "z". Returns how high the camera is above the floor in the same measure, or None."""
    h, w = points.shape[:2]
    for x in items:
        a, b, c, d = x["b"]
        z = points[int((b + d / 4) * h):int((b + d * .75) * h) + 1, int((a + c / 4) * w):int((a + c * .75) * w) + 1, 2]
        z = z[np.isfinite(z)]
        if x["t"] == "Prop" and len(z):
            x["z"] = round(float(np.median(z)), 2)
    floor = None if up is None else floor_height(points, up)
    return None if floor is None else round(-floor, 2)


def match_scale(points, people, focal):
    """The room and the people come from two models. This is what makes the room fit the people."""
    h, w = points.shape[:2]
    ratios = []
    for p in people:
        for x, y, z in np.asarray(p):
            u, v = int(w / 2 + x * focal / z), int(h / 2 + y * focal / z)
            if 0 <= u < w and 0 <= v < h and np.isfinite(points[v, u, 2]) and points[v, u, 2] > 0:
                ratios.append(z / points[v, u, 2])
    s = float(np.median(ratios)) if len(ratios) > 3 else 1.
    return s if .2 < s < 5 else 1.


def known_things(text, up, focal, w, h):
    """Things whose real height everybody knows: [(name, height in metres, height compared with the camera's, ray to the foot)]."""
    out = []
    for x in raw(text):
        try:
            name, high, (a, b, c, d) = str(x["name"]).strip()[:24], float(x["cm"]) / 100, (float(v) / 1000 for v in x["box"])
        except (KeyError, TypeError, ValueError):
            continue
        if not name or not .3 <= high <= 3 or not .01 < c - a < .5 or d > .99 or b < .01:  # cut off, or no single thing
            continue
        top, foot = (np.array([((a + c) / 2 - .5) * w / focal, (v - .5) * h / focal, 1.]) * FLIP for v in (b, d))
        slope = lambda ray: ray @ up / np.linalg.norm(ray - up * (ray @ up))
        if slope(foot) < -.03 and slope(top) > slope(foot):
            out.append((name, high, 1 - slope(top) / slope(foot), foot))
    return out


def place_scale(points, up, man, things):
    """What makes an empty place fit real life. The depth model, a painted man of 1.75 m and every known thing each say how high the camera is
    above the floor. Each of them is sometimes far off, so the middle one counts."""
    floor = floor_height(points, up)
    if floor is None:
        return 1.
    eyes = [-floor, *(high / part for _, high, part, _ in things)]
    if man is not None:
        height = np.asarray(man, np.float64) * FLIP @ up
        nose, feet = height[0], height[[10, 13]].mean()
        if nose - feet > .8:  # he stands
            eyes.append(1.54 * -feet / (nose - feet) + .08)
    s = float(np.median(eyes)) / -floor
    return s if .2 < s < 5 else 1.


def sizes(things, up, place):
    """How high the known things are in the place as it was measured: [name, x, z, height], metres in set space."""
    base, ground = place
    eye = -ground @ up
    return [[name, *(round(float(v), 2) for v in (base @ (foot * eye / -(foot @ up) - ground))[[0, 2]]), round(float(part * eye), 2)] for name, _, part, foot in things]


def scene(points, image, people, focal, place, parts=(), wide=56):
    """The room as a coarse grid of coloured patches in set space, without its people. Lengths in cm."""
    base, ground = place
    h, w = points.shape[:2]
    tall = max(8, round(wide * h / w))
    ys, xs = np.linspace(0, h - 1, tall + 1), np.linspace(0, w - 1, wide + 1)
    grid = points[ys.round().astype(int)][:, xs.round().astype(int)].astype(np.float64)
    hole = np.zeros(grid.shape[:2], bool)
    gx, gy = np.meshgrid(xs, ys)
    for p in people:
        p = np.asarray(p)
        for a, b in BONES:
            for t in np.linspace(0, 1, 8):
                x, y, z = p[a] + (p[b] - p[a]) * t
                hole |= (gx - w / 2 - x * focal / z) ** 2 + (gy - h / 2 - y * focal / z) ** 2 < ((.26 if a == 0 else .2) * focal / z + w / wide * .7) ** 2
    small = np.asarray(image, np.float64)
    color = np.array([[small[int(ys[r]):max(int(ys[r]) + 1, int(ys[r + 1])), int(xs[c]):max(int(xs[c]) + 1, int(xs[c + 1]))].mean((0, 1)) for c in range(wide)] for r in range(tall)])
    cell = hole[:-1, :-1] | hole[1:, :-1] | hole[:-1, 1:] | hole[1:, 1:]
    fill(grid, hole)
    fill(color, cell)
    grid = np.where(np.isfinite(grid) & (np.abs(grid) < 60), grid, np.nan)
    space = (grid * FLIP - ground) @ base.T
    p = [None if np.isnan(q).any() else [int(round(v * 100)) for v in q] for q in space.reshape(-1, 3)]
    color = (color * 255 * .85 + 255 * .15 * color.mean()).clip(0, 255).astype(int).reshape(-1, 3)
    outside = np.zeros(hole.shape, bool)  # the sea in a window is not the end of the room
    for kind, (u, v, du, dv), _ in parts:
        if kind == "window":
            outside |= (gx >= u * w) & (gx <= (u + du) * w) & (gy >= v * h) & (gy <= (v + dv) * h)
    box = closed(np.where(outside[..., None], np.nan, space), color.reshape(tall, wide, 3), -base @ ground)
    if box and not box["open"]:
        box.update(fitted(box, points, place))
    return {"w": wide, "h": tall, "p": p, "c": "".join("%02x%02x%02x" % tuple(c) for c in color), "box": box,
            "blocks": blocks(space, hole, box, parts, base, ground, focal, w, h) if box else []}


def shape(points, place, wide=256):
    """The surface of the place, fine enough to recognise everything in it, as a small PNG in base64: x, y and z side by side,
    each in mm + 32768 (red: high byte, green: low byte), blue: 255 where something was seen."""
    base, ground = place
    h, w = points.shape[:2]
    wide = min(wide, w)
    tall = max(8, min(255, round(wide * h / w)))
    ys, xs = np.linspace(0, h - 1, tall).round().astype(int), np.linspace(0, w - 1, wide).round().astype(int)
    p = points[ys][:, xs].astype(np.float64)
    ok = np.isfinite(p).all(-1) & (p[..., 2] > 0)
    far = np.linalg.norm(np.where(ok[..., None], p, 1), axis=-1)
    p = np.where(ok[..., None], p * np.minimum(1, 25 / np.maximum(far, 1e-6))[..., None], 0)  # what is outside a window comes closer
    space = (p * FLIP - ground) @ base.T
    v = np.concatenate([space[..., k] for k in range(3)], 1)
    v = np.clip((v * 1000).round() + 32768, 0, 65535).astype(np.uint16)
    rgb = np.stack([v >> 8, v & 255, np.tile(ok, 3) * 255], -1).astype(np.uint8)
    out = io.BytesIO()
    Image.fromarray(rgb).save(out, "PNG")
    return base64.b64encode(out.getvalue()).decode()


def walls(space, eye, turn):
    """Where the four walls of a room stand that is turned by so many degrees, as x and z in its box, cm: [left, right, back, front]. None for a wall that is not seen."""
    a = space[:-1, :-1]
    n = np.cross(space[:-1, 1:] - a, space[1:, :-1] - a)
    size = np.linalg.norm(n, axis=-1, keepdims=True)
    n = n / np.where(size > 1e-9, size, np.nan)
    ray = a - eye
    s, c = math.sin(math.radians(turn)), math.cos(math.radians(turn))
    out = []
    for axis in ([c, 0, -s], [s, 0, c]):
        for way in (-1, 1):
            far = np.where(np.abs(n @ axis) > .9, ray @ axis * way, np.nan)
            flat = far[(far > .4) & (far < 25)]
            if len(flat) < .01 * far.size:
                out.append(None)
                continue
            count, edges = np.histogram(flat, np.arange(flat.min() - .1, flat.max() + .2, .1))
            wide = np.convolve(count, np.ones(3), "same")
            at = edges[np.flatnonzero(wide >= .4 * wide.max())[-1]]  # what stands before a wall is no wall
            out.append(round((_foot(np.abs(far - at) < .4, (np.abs(n[..., 1]) > .9) & (a[..., 1] < .3), ray, eye[1], ray @ axis * way)
                              or float(np.median(flat[np.abs(flat - at) < .2]))) * way * 100 + float(eye @ axis) * 100))
    return out


def _foot(wall, floor, ray, tall, far):
    """How far away a wall meets the floor: a wall is often measured as if it leaned."""
    row = np.arange(len(wall))[:, None]
    low = np.where(wall, row, -1).max(axis=0)
    under = np.where(floor & (row > low), row, len(wall) * 9).min(axis=0)
    col = np.flatnonzero((low >= 0) & (under - low < 9))
    if len(col) < 8:
        return None
    foot = [far[r, col] * tall / np.maximum(-ray[r, col, 1], 1e-3) for r in (low[col] + 1, under[col])]
    return float(np.median(np.mean(foot, axis=0)))


def blocks(space, hole, box, parts, base, ground, focal, w, h):
    """Windows and doors as flat panels on a wall, furniture as plain boxes. In the turned room of closed(), cm.
    [kind, x0, x1, y0, y1, z0, z1], a panel is flat in x or z, furniture has its name behind."""
    s, c = math.sin(math.radians(box["a"])), math.cos(math.radians(box["a"]))
    room = np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]])
    eye = room @ (-base @ ground) * 100
    x0, x1, z0, z1, top = *box["x"], *box["z"], box["h"]
    ray = lambda u, v: room @ base @ (np.array([(u - .5) * w / focal, (v - .5) * h / focal, 1.]) * FLIP)
    rows, cols = space.shape[:2]
    inside = space @ room.T * 100
    out = []
    for kind, (u, v, du, dv), name in parts:
        if kind != "furniture":
            if box["open"]:
                continue
            d = ray(u + du / 2, v + dv / 2)
            hits = [((lim - eye[ax]) / d[ax], ax, lim) for ax, lim in ((0, x0), (0, x1), (2, z0), (2, z1)) if abs(d[ax]) > 1e-6 and (lim - eye[ax]) / d[ax] > 0]
            if not hits:
                continue
            t, ax, lim = min(hits)
            along, (lo, hi) = 2 - ax, (z0, z1) if ax == 0 else (x0, x1)
            ends = []
            for q in (u, u + du):
                r = ray(q, v + dv / 2)
                k = (lim - eye[ax]) / r[ax] if abs(r[ax]) > 1e-6 else -1
                ends.append(eye[along] + k * r[along] if k > 0 else (hi if r[along] > 0 else lo))
            a, b = (min(hi, max(lo, e)) for e in sorted(ends))
            up = []
            for q in (v, v + dv):
                r = ray(u + du / 2, q)
                up.append(min(top, max(0., eye[1] + (lim - eye[ax]) / r[ax] * r[1])) if (lim - eye[ax]) * r[ax] > 0 else (top if r[1] > 0 else 0.))
            y1, y0 = up
            if kind == "door" and y0 < 40:
                y0 = 0.
            if b - a < 15 or y1 - y0 < 15:
                continue
            flat = [lim, lim, y0, y1, a, b] if ax == 0 else [a, b, y0, y1, lim, lim]
            out.append([kind, *(int(round(e)) for e in flat)])
            continue
        r0, r1, c0, c1 = round(v * rows), round((v + dv) * rows), round(u * cols), round((u + du) * cols)
        p = inside[r0:r1, c0:c1][~hole[r0:r1, c0:c1]]
        p = p[np.isfinite(p).all(-1)]
        p = p[(p[:, 1] > 8) & (p[:, 0] > x0 + 12) & (p[:, 0] < x1 - 12) & (p[:, 2] > z0 + 12) & (p[:, 2] < z1 - 12)]
        if len(p) < 6:
            continue
        far = np.linalg.norm(p - eye, axis=1)
        p = p[far < np.median(far) * 1.35]
        lo, hi = np.percentile(p, 6, 0), np.percentile(p, 94, 0)
        thick = max(20., .35 * max(hi[0] - lo[0], hi[2] - lo[2]))  # only the near sides are seen
        for ax in (0, 2):
            if hi[ax] - lo[ax] < thick:
                lo[ax], hi[ax] = (hi[ax] - thick, hi[ax]) if eye[ax] > hi[ax] else (lo[ax], lo[ax] + thick)
        if hi[1] - lo[1] < 25 or max(hi - lo) > 450:  # papers on the floor and whole walls are no boxes
            continue
        low = 0. if lo[1] < 60 else lo[1]
        out.append([kind, *(int(round(e)) for e in (lo[0], hi[0], low, hi[1], lo[2], hi[2])), name])
    return out


def closed(space, color, eye):
    """Plain walls and floor for the sides the picture does not show. a: how the room is turned, degrees; cm; colours of floor, walls, top."""
    a, b, c = space[:-1, :-1], space[:-1, 1:], space[1:, :-1]
    n = np.cross(b - a, c - a)
    size = np.linalg.norm(n, axis=-1)
    ok = np.isfinite(size) & (size > 1e-6)
    n = n[ok] / size[ok][:, None]
    flat = np.abs(n[:, 1]) > .85
    side = np.abs(n[:, 1]) < .3
    pts, col, size = a[ok], color[ok], np.minimum(size[ok], np.percentile(size[ok], 90)) if ok.any() else size[ok]
    if len(pts) < 20:
        return None
    turn = 0.
    if side.sum() > 20:  # walls stand square to each other, so every wall votes for the same quarter turn
        t = np.arctan2(n[side, 0], n[side, 2])
        turn = math.atan2(float((size[side] * np.sin(4 * t)).sum()), float((size[side] * np.cos(4 * t)).sum())) / 4
    x = np.stack([pts @ [math.cos(turn), 0, -math.sin(turn)], pts @ [math.sin(turn), 0, math.cos(turn)]], -1)
    e = np.array([eye @ [math.cos(turn), 0, -math.sin(turn)], eye @ [math.sin(turn), 0, math.cos(turn)]])
    facing = np.abs(np.stack([n @ [math.cos(turn), 0, -math.sin(turn)], n @ [math.sin(turn), 0, math.cos(turn)]], -1)) > .9

    def wall(k, end):  # a window is deeper than the wall it is in
        m = facing[:, k] & (np.abs(x[:, k] - end) < .35)
        return float(np.median(x[m, k])) if m.sum() > .02 * len(pts) else end
    lo = np.minimum([wall(k, end) for k, end in enumerate(np.percentile(x, 2, 0))], e - 1.2)
    hi = np.maximum([wall(k, end) for k, end in enumerate(np.percentile(x, 98, 0))], e + 1.2)
    tone = lambda m, d: "%02x%02x%02x" % tuple(int(v) for v in (np.median(col[m], 0) if m.sum() > 8 else np.median(col, 0) * d))
    above = pts[flat & (pts[:, 1] > eye[1] + .8), 1]  # what is seen of the ceiling
    top = float(np.median(above)) if len(above) > .03 * len(pts) else max(2.8, float(np.percentile(pts[:, 1], 98)))
    low = flat & (pts[:, 1] < .4)
    return {"a": round(math.degrees(turn), 1), "x": [round(float(lo[0]) * 100), round(float(hi[0]) * 100)], "z": [round(float(lo[1]) * 100), round(float(hi[1]) * 100)],
            "h": round(min(12., top) * 100), "c": [tone(low, .8), tone(side, 1), tone(flat & (pts[:, 1] > 2), .7)], "open": bool((hi - lo).max() > 25)}


LEFT, RIGHT, FLOOR, CEILING, FAR = range(5)


def sides_hit(size, eye, way):
    """Which side of a box each ray meets. size: left, right, far, near and top, metres, and how it is turned, degrees."""
    left, right, far, near, top, turn = size
    s, c = math.sin(math.radians(turn)), math.cos(math.radians(turn))
    into = lambda v: np.stack([v[..., 0] * c - v[..., 2] * s, v[..., 1], v[..., 0] * s + v[..., 2] * c], -1)
    e, d = into(eye), into(way)
    with np.errstate(divide="ignore", invalid="ignore"):
        t = np.where(d > 0, (np.array([right, top, near]) - e) / d, np.where(d < 0, (np.array([left, 0, far]) - e) / d, np.inf))
    k = t.argmin(-1)
    return 2 * k + (np.take_along_axis(d, k[..., None], -1)[..., 0] > 0)


def fitted(box, points, place, wide=320):
    """The box moved until its floor, its ceiling and its walls are where the picture shows them. Alone, each wall is some centimetres off, and
    then what is painted around the picture does not go on from it."""
    base, ground = place
    step = max(1, points.shape[1] // wide)
    p = (points[::step, ::step].astype(np.float64) * FLIP - ground) @ base.T
    eye = -ground @ base.T
    n = np.full(p.shape, np.nan)
    n[1:-1, 1:-1] = np.cross(p[2:, 1:-1] - p[:-2, 1:-1], p[1:-1, 2:] - p[1:-1, :-2])
    n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12
    start = np.array([*box["x"], *box["z"], box["h"]]) / 100
    s, c = math.sin(math.radians(box["a"])), math.cos(math.radians(box["a"]))
    across, deep = np.array([c, 0, -s]), np.array([s, 0, c])
    side = np.full(p.shape[:2], -1)
    for k, out, at, near in ((LEFT, across, start[0], 1), (RIGHT, across, start[1], 1), (FAR, deep, start[2], 1), (FLOOR, [0, 1, 0], 0, .25), (CEILING, [0, 1, 0], start[4], .5)):
        side[(np.abs(n @ out) > .8) & (np.abs(p @ out - at) < near)] = k
    seen = side >= 0
    if seen.mean() < .2:
        return {}
    way, side, start = p[seen] - eye, side[seen], np.array([*start, box["a"]])
    cell = np.array([.01, .01, .01, .01, .01, .1])
    stays = np.array([1, 1, 1, 1, 1, 100]) * 1e-6  # a few degrees look much the same: there the walls themselves know it better
    wrong = lambda size: (sides_hit(size, eye, way) != side).mean() + (stays * np.abs(size - start) / cell).sum()
    moves = [np.eye(6)[k] * w for k in (0, 1, 2, 4, 5) for w in (-1, 1)]
    moves += [np.eye(6)[k] * v + np.eye(6)[j] * w for k, j in ((0, 2), (1, 2), (2, 4), (0, 5), (1, 5), (2, 5)) for v in (-1, 1) for w in (-1, 1)]
    best, least = start, wrong(start)
    for reach in (16, 8, 4, 2, 1):
        while True:
            found = min(((wrong(size), k) for k, size in enumerate(best + m * reach * cell for m in moves)))
            if found[0] >= least:
                break
            least, best = found[0], best + moves[found[1]] * reach * cell
    left, right, far, near, top = (round(float(v) * 100) for v in best[:5])
    return {"a": round(float(best[5]), 1), "x": [left, right], "z": [far, near], "h": top}


def fill(a, hole):
    """Close holes along each row, from what is left and right of them."""
    for r in range(len(a)):
        ok = np.flatnonzero(~hole[r] & np.isfinite(a[r]).all(-1))
        bad = np.flatnonzero(hole[r])
        if len(ok) and len(bad):
            for k in range(3):
                a[r, bad, k] = np.interp(bad, ok, a[r, ok, k])
