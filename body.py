"""The mannequin of a character: the body the pose model sees in every view of the sheet, in one neutral pose, with what each point of it follows."""
import io

import numpy as np
from PIL import Image

from .look import JOINTS

TALL = 1.7  # the joints of the storyboard are for a body of this height
WIDE = 512  # of the picture in which the body is kept
PELVIS, CHEST, HEAD = 0, 1, 2
# the joint where each part begins: neck, right and left shoulder and elbow, right and left hip, knee and ankle. A hand goes with its forearm
STARTS = {1: HEAD, 2: 3, 3: 4, 5: 5, 6: 6, 8: 7, 9: 8, 10: 9, 11: 10, 12: 11, 13: 12}


def views(picture):
    """The boxes of the people on a sheet, from left to right."""
    a = np.asarray(picture.convert("RGB")).astype(int)
    ground = np.median(np.concatenate([a[0], a[:, 0], a[:, -1]]), 0)
    seen = np.abs(a - ground).max(2) > 40
    columns = np.concatenate([[False], seen.sum(0) > .03 * a.shape[0], [False]])
    edges = np.flatnonzero(columns[1:] != columns[:-1]).reshape(-1, 2)
    boxes = []
    for x0, x1 in edges:
        rows = np.flatnonzero(seen[:, x0:x1].sum(1) > 4)
        if x1 - x0 > .02 * a.shape[1] and rows[-1] - rows[0] > .4 * a.shape[0]:
            boxes.append((int(x0), int(rows[0]), int(x1), int(rows[-1]) + 1))
    return boxes


def cut(picture):
    """Every view with a wide edge around it, all in the same size. A sheet that can't be split is one view."""
    picture = picture.convert("RGB")
    boxes = views(picture) or [(0, 0, *picture.size)]
    wide, high = (round(1.1 * max(b[i + 2] - b[i] for b in boxes)) for i in (0, 1))
    size = max(wide, high * 2 // 3), high
    out = []
    for x0, y0, x1, y1 in boxes:
        page = Image.new("RGB", size, picture.getpixel((0, 0)))
        page.paste(picture.crop((x0, y0, x1, y1)), ((size[0] - x1 + x0) // 2, (size[1] - y1 + y0) // 2))
        out.append(page)
    return out


def followed(joints, points, parents):
    """The part each joint of the rig belongs to, -1 in the trunk."""
    size = np.ones(len(joints), int)
    for i in range(len(joints) - 1, 0, -1):
        size[parents[i]] += size[i]
    part = np.full(len(joints), -1)
    for point, name in STARTS.items():
        far = np.linalg.norm(joints - points[point], axis=1)
        near = np.flatnonzero(far < far.min() + .015)
        part[near[np.argmax(size[near])]] = name
    for i in range(1, len(joints)):
        if part[i] < 0:
            part[i] = part[parents[i]]
    return part


def spread(points, weights, along):
    """How far points reach to both sides of a line."""
    side = points - np.outer(points @ along, along)
    side = side - np.average(side, axis=0, weights=weights)
    return np.sqrt(np.average((side ** 2).sum(1), weights=weights))


BONES = {3: (2, 3), 4: (3, 4), 5: (5, 6), 6: (6, 7), 7: (8, 9), 8: (9, 10), 10: (11, 12), 11: (12, 13)}
unit = lambda v: v / np.linalg.norm(v)
hips = lambda J: J[[8, 11]].mean(0)


def measured(view, rest, joints, weights):
    """How much longer and wider every part is drawn than in the neutral body. The model puts a big head and short legs down to
    a camera high above an ordinary body, so its own bones are no use: only where they are in the picture is."""
    J = view["pred_keypoints_3d"][JOINTS]
    flat, seen = ((p[:, :2] / p[:, 2:]) for p in (J + view["pred_cam_t"], view["pred_vertices"] + view["pred_cam_t"]))
    up, side = unit(J[1] - hips(J)), unit(J[5] - J[2])
    front = unit(np.cross(side, up))
    k = np.ptp(rest[:, 1]) / np.ptp(seen[:, 1])
    out = np.ones((13, 2))
    size = lambda a, b: np.linalg.norm(a - b)
    for part, (a, b) in BONES.items():
        lean = unit(J[b] - J[a]) @ front
        out[part, 0] = k * size(flat[a], flat[b]) / np.sqrt(1 - lean ** 2) / size(joints[a], joints[b])
        w = weights[:, part] * (weights[:, part] > .9)
        out[part, 1] = k * spread(seen, w, unit(flat[b] - flat[a])) / spread(rest[:, :2], w, unit(joints[b, :2] - joints[a, :2]))
    out[[PELVIS, CHEST], 0] = k * size(flat[1], hips(flat)) / size(joints[1], hips(joints))
    out[CHEST, 1] = k * size(flat[2], flat[5]) / size(joints[2], joints[5])
    out[PELVIS, 1] = k * size(flat[8], flat[11]) / size(joints[8], joints[11])
    head = weights[:, HEAD] > .9
    out[HEAD] = k * (flat[1, 1] - seen[head, 1].min()) / (rest[head, 1].max() - joints[1, 1]), k * np.ptp(seen[head, 0]) / np.ptp(rest[head, 0])
    for foot, ankle in ((9, 10), (12, 13)):
        w = weights[:, foot] > .9
        out[foot] = k * (seen[w, 1].max() - flat[ankle, 1]) / (joints[ankle, 1] - rest[w, 1].min())
    return out, abs(front[2])


def fitted(views, rest, joints, weights):
    """The neutral body with the lengths and widths of the drawing. Only views from the front and from behind show them."""
    found = [measured(v, rest, joints, weights) for v in views]
    facing = max(f for _, f in found)
    size = np.mean([m for m, f in found if f > facing - .15], axis=0)
    for a, b in ((3, 5), (4, 6), (7, 10), (8, 11), (9, 12)):
        size[[a, b]] = size[[a, b]].mean(0)
    size = size.clip(.5, 1.8)
    J, moved = joints, np.zeros_like(joints)
    middle, spine, across = hips(J), unit(J[1] - hips(J)), np.array([1., 0, 0])
    trunk = lambda part, p: p + np.outer(p @ spine, spine) * (size[part, 0] - size[part, 1]) + p * (size[part, 1] - 1)
    moved[1] = trunk(CHEST, (J[1] - middle)[None])[0]
    for i in (8, 11):
        moved[i] = trunk(PELVIS, (J[i] - middle)[None])[0]
    for i in (2, 5):
        moved[i] = moved[1] + (J[i] - J[1]) * size[CHEST, 1]
    moved[0] = moved[1] + (J[0] - J[1]) * (size[HEAD, 1], size[HEAD, 0], size[HEAD, 1])
    for part, (a, b) in BONES.items():
        moved[b] = moved[a] + (J[b] - J[a]) * size[part, 0]
    parts = np.zeros((13, *rest.shape))
    parts[PELVIS] = trunk(PELVIS, rest - middle)
    parts[CHEST] = moved[1] + trunk(CHEST, rest - J[1])
    parts[HEAD] = moved[1] + (rest - J[1]) * (size[HEAD, 1], size[HEAD, 0], size[HEAD, 1])
    for part, (a, b) in BONES.items():
        p, along = rest - J[a], unit(J[b] - J[a])
        parts[part] = moved[a] + p * size[part, 1] + np.outer(p @ along, along) * (size[part, 0] - size[part, 1])
    for foot, ankle in ((9, 10), (12, 13)):
        parts[foot] = moved[ankle] + (rest - J[ankle]) * size[foot, 0]
    return np.einsum("vp,pvc->vc", weights, parts), moved


def mannequin(views, vertices, points, joints, parents, skin, faces):
    """views: what the pose model saw in each view. The rest is the neutral body; skin: (joint, vertex, weight) of the rig.
    Gives the joints and the file, a picture whose colours are the numbers."""
    points = points[JOINTS]
    part = followed(joints, points, parents)
    weights = np.zeros((len(vertices), 13))
    trunk = np.zeros(len(vertices))
    joint, vertex, weight = skin
    held = part[joint]
    np.add.at(weights, (vertex[held >= 0], held[held >= 0]), weight[held >= 0])
    np.add.at(trunk, vertex[held < 0], weight[held < 0])
    low, high = points[[8, 11], 1].mean(), points[[2, 5], 1].mean()
    up = np.clip((vertices[:, 1] - low) / (high - low), 0, 1)
    up = up * up * (3 - 2 * up)
    weights[:, PELVIS], weights[:, CHEST] = trunk * (1 - up), trunk * up
    weights /= weights.sum(1, keepdims=True)
    vertices, points = fitted(views, vertices, points, weights)
    best = np.argsort(-weights, axis=1)[:, :3]
    w = np.take_along_axis(weights, best, 1)
    w = np.round(255 * w / w.sum(1, keepdims=True))
    floor, k = vertices[:, 1].min(), TALL / np.ptp(vertices[:, 1])
    middle = points[[8, 11]].mean(0) * (1, 0, 1) + (0, floor, 0)
    put = lambda v: (v - middle) * k
    data = b"".join([np.array([len(vertices), len(faces)], "<u4").tobytes(), np.round(put(vertices) * 1e4).astype("<i2").tobytes(),
                     faces.astype("<u2").tobytes(), best.astype("u1").tobytes(), w.astype("u1").tobytes()])
    high = -(-len(data) // (3 * WIDE))
    file = io.BytesIO()
    Image.frombytes("RGB", (WIDE, high), data.ljust(3 * WIDE * high, b"\0")).save(file, "PNG")
    return np.round(put(points), 4).tolist(), file.getvalue()
