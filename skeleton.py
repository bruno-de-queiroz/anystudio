"""Draws posed figures as the coloured lines that a pose ControlNet reads. Everybody moves into the pose a little: MiniMax H3 follows a moving pose, a still one it often leaves out."""
import json
import math

import numpy as np
from PIL import Image, ImageDraw

FRAMES, STILL = 22, 15  # the pose is reached at frame 15 and held
# OpenPose: nose, neck, right arm, left arm, right leg, left leg, then right eye, left eye, right ear, left ear
BONES = ((1, 2), (1, 5), (2, 3), (3, 4), (5, 6), (6, 7), (1, 8), (8, 9), (9, 10), (1, 11), (11, 12), (12, 13), (1, 0), (0, 14), (14, 16), (0, 15), (15, 17))
COLORS = ((255, 0, 0), (255, 85, 0), (255, 170, 0), (255, 255, 0), (170, 255, 0), (85, 255, 0), (0, 255, 0), (0, 255, 85), (0, 255, 170), (0, 255, 255), (0, 170, 255),
          (0, 85, 255), (0, 0, 255), (85, 0, 255), (170, 0, 255), (255, 0, 255), (255, 0, 170), (255, 0, 85))
OVAL = [(math.cos(a), math.sin(a)) for a in np.linspace(0, 2 * math.pi, 40)]


def read(text):
    """[{"to": 18 points, "from": 18 points, "hide": [joints nobody sees]}], who is far away first. Refuses anything else."""
    people = []
    for p in json.loads(text):
        to, start = (np.asarray(p[k], dtype=float) for k in ("to", "from"))
        if to.shape != (18, 2) or start.shape != (18, 2) or not np.isfinite([to, start]).all():
            raise ValueError("A pose needs 18 points")
        people.append((to, start, {int(j) for j in p.get("hide", [])}))
    return people


def draw(people, width, height, t):
    """One moment. t: 0 at the start, 1 in the pose."""
    im = Image.new("RGB", (width, height))
    d, thick = ImageDraw.Draw(im), max(2, round(min(width, height) / 184))
    for to, start, hide in people:
        at = to + (start - to) * (1 - t) ** 2
        for (a, b), color in zip(BONES, COLORS):
            if a in hide or b in hide:
                continue
            half, mid = (at[b] - at[a]) / 2, (at[a] + at[b]) / 2
            side = np.array([-half[1], half[0]]) / (math.hypot(*half) or 1) * thick
            d.polygon([tuple(mid + half * c + side * s) for c, s in OVAL], fill=tuple(int(v * .6) for v in color))
        for j, color in enumerate(COLORS):
            if j not in hide:
                x, y = at[j]
                d.ellipse((x - thick, y - thick, x + thick, y + thick), fill=color)
    return im


def film(text, width, height):
    people = read(text)
    return np.stack([np.asarray(draw(people, width, height, min(1, i / STILL)), dtype=np.float32) / 255 for i in range(FRAMES)])
