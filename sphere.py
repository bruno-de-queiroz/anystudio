"""An open place as three flat pictures: a strip that goes all the way around at eye level, the ground from straight above and the sky overhead. They are cut out of its pictures, laid out apart from each other
on one sheet and painted together, once. Put together again they are its panorama, which goes all the way around, up and down."""
import math

import numpy as np

from . import inside, sides

WIDE = 1536  # pixels of the strip, once around
SHARE = .2  # of the width of the sheet: what of the strip is there twice, half of it at each end
ABOVE, BELOW = 50, 47.5  # degrees of the strip, from the horizon
GROUND, SKY = 1.45, 1.28  # half of these pieces, in heights of the camera
FADE = 8  # degrees in which a piece goes over into the strip
RIM = 6  # pixels at the edge of a piece, which are painted darker
RADIUS = 20  # metres, of a place that nobody gave a size
PAPER = 110, 110, 110  # a dark one was taken for a night sky
KEPT = .1  # how deep in a picture, in parts of its height, it begins to hold
EMPTY = 255, 0, 255


def _layout(width):
    """How large the sheet is, and where each piece is on it: (left, top, wide, high). Every number is one that Qwen takes as it is. width: once around."""
    whole = round(width / (1 - SHARE))
    piece, top, gap = round(width * 5 / 256) * 16, round(width / 512) * 16, round(width / 768) * 32
    high = round((ABOVE + BELOW) / 360 * width / 16) * 16
    low = top + high + gap
    return (whole, low + piece + top), {"strip": (0, top, whole, high), "ground": (whole // 2 - gap // 2 - piece, low, piece, piece), "sky": (whole // 2 + gap // 2, low, piece, piece)}


def _ways(name, wide, high):
    """Where one looks at each pixel of a piece, as right, up and ahead. Ahead is up on the ground and down in the sky."""
    u, v = np.meshgrid((np.arange(wide) + .5) / wide * 2 - 1, (np.arange(high) + .5) / high * 2 - 1)
    if name == "strip":
        across, up = u * math.pi / (1 - SHARE), np.radians(ABOVE - (v + 1) / 2 * (ABOVE + BELOW))
        d = np.sin(across) * np.cos(up), np.sin(up), np.cos(across) * np.cos(up)
    else:
        d = (u * GROUND, 0 * u - 1, -v * GROUND) if name == "ground" else (u * SKY, 0 * u + 1, v * SKY)
    d = np.stack(d, -1)
    return d / np.linalg.norm(d, axis=-1, keepdims=True)


def _reached(eye, d, ball):
    """The points of the place that one sees from the eye: on the ground, or on the ball around it."""
    x, z, r = (ball[k] / 100 for k in "xzr") if ball else (eye[0], eye[2], RADIUS)
    off = eye - [x, 0, z]
    b = d @ off
    t = np.sqrt(np.maximum(b * b - off @ off + r * r, 0)) - b
    down = d[..., 1] < -1e-6
    return eye + d * np.where(down, np.minimum(t, eye[1] / np.where(down, -d[..., 1], 1)), t)[..., None]


def _shown(photo, cam, points):
    """What a picture shows of these points, and how deep in it they are, from 0 at its edge on."""
    high, wide = photo.shape[:2]
    x, y, z = inside.project(points, inside.opened(cam)[0], wide, high)
    x, y = x - .5, y - .5
    deep = np.where(z > .05, np.minimum(np.minimum(x, y), np.minimum(wide - 1 - x, high - 1 - y)) / high, 0)
    return sides.sampled(photo, np.where(deep > 0, x, 0), np.where(deep > 0, y, 0)), deep


def sheet(pictures, box, width=WIDE):
    """The draft of an open place, magenta where no picture shows it, the sky overhead plain, and how free each part of it is: white is painted, and a picture gets darker towards its middle, so that no line is left around it.
    pictures: [(photo, camera, walls)], the photo first"""
    eye = inside.opened(pictures[0][1])[0]
    ways = inside.facing(eye[3], 0)
    (wide, high), pieces = _layout(width)
    top = pictures[0][0]
    top = np.median(top[:max(1, len(top) // 20)], (0, 1))
    draft, free = np.full((high, wide, 3), PAPER, np.float32), np.zeros((high, wide, 3), np.float32)
    for name, (x, y, w, h) in pieces.items():
        points = _reached(eye[:3], _ways(name, w, h) @ ways, (box or {}).get("ball"))
        flat, deep = _shown(*pictures[0][:2], points)
        for photo, cam, *_ in pictures[1:]:
            more, there = _shown(photo, cam, points)
            both = (deep > 0) & (there > 0)
            if both.any():
                more = more * np.clip(np.median(flat[both], 0) / np.maximum(np.median(more[both], 0), 1), .6, 1.6)
            flat, deep = np.where(deep[..., None] > 0, flat, more), np.where(deep > 0, deep, there)
        deep = deep[..., None]
        rest = top if name == "sky" else EMPTY  # now and then the sky is left as it is
        draft[y:y + h, x:x + w] = rest + (flat - rest) * np.clip(deep / KEPT, 0, 1)  # a hard edge is painted as a line
        free[y:y + h, x:x + w] = 255 * (1 - np.clip((deep - KEPT) / (1 - KEPT), 0, 1))
    return draft, free


def closed(painted):
    """The painted pieces as one panorama, twice as wide as it is high, whose middle is ahead."""
    width = round(painted.shape[1] * (1 - SHARE))
    _, pieces = _layout(width)
    high = width // 2
    across, up = np.meshgrid(((np.arange(width) + .5) / width * 2 - 1) * math.pi, (.5 - (np.arange(high) + .5) / high) * math.pi)
    right, ahead, above = np.sin(across) * np.cos(up), np.cos(across) * np.cos(up), np.maximum(np.abs(np.sin(up)), 1e-6)

    def piece(name, u, v):
        x, y, w, h = pieces[name]
        cut = painted[y:y + h, x:x + w]
        return sides.sampled(cut, np.clip((u + 1) / 2 * w - .5, RIM, w - 1 - RIM), np.clip((v + 1) / 2 * h - .5, RIM, h - 1 - RIM))

    degrees = np.degrees(up)
    out = piece("strip", across / math.pi * (1 - SHARE), (ABOVE - degrees) / (ABOVE + BELOW) * 2 - 1)
    for name, size, end, sign in (("ground", GROUND, BELOW, -1), ("sky", SKY, ABOVE, 1)):
        part = np.clip((degrees * sign - (end - FADE - 2)) / FADE, 0, 1)[..., None]
        out = out * (1 - part) + piece(name, right / above / size, ahead / above / size * sign) * part
    return out
