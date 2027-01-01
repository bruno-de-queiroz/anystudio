"""An open place as one picture that goes all the way around, up and down. Its pictures lie on a green sheet where they belong, and a LoRA that was trained for it paints the green, once."""
import math

import numpy as np
from scipy import ndimage as nd

from . import inside, sides

WIDE = 2048  # pixels, once around
MORE = 160  # pixels that are there a second time at each end
SHARE = 2 * MORE / (WIDE + 2 * MORE)  # of the width of the sheet
RADIUS = 20  # metres, of a place that nobody gave a size
EMPTY = 0, 255, 0  # the LoRA knows this green
OFF = 16  # pixels by which the painted photo may have moved


def _ways(width):
    """Where one looks at each pixel, as right, up and ahead."""
    across, up = np.meshgrid(((np.arange(width) + .5) / width * 2 - 1) * math.pi, (.5 - (np.arange(width // 2) + .5) / (width // 2)) * math.pi)
    return np.stack([np.sin(across) * np.cos(up), np.sin(up), np.cos(across) * np.cos(up)], -1)


def _reached(eye, d, ball):
    """The points of the place that one sees from the eye: on the ground, or on the ball around it."""
    x, z, r = (ball[k] / 100 for k in "xzr") if ball else (eye[0], eye[2], RADIUS)
    off = eye - [x, 0, z]
    b = d @ off
    t = np.sqrt(np.maximum(b * b - off @ off + r * r, 0)) - b
    down = d[..., 1] < -1e-6
    return eye + d * np.where(down, np.minimum(t, eye[1] / np.where(down, -d[..., 1], 1)), t)[..., None]


def _shown(photo, cam, points):
    """What a picture shows of these points, and where it shows them."""
    high, wide = photo.shape[:2]
    small = min(1, WIDE * 2 * math.atan(18 / cam["lens"]) / (2 * math.pi) / wide)  # much finer than the sheet, it would flicker there
    if small < 1:
        wide, high = round(wide * small), round(high * small)
        photo = sides.pixels(sides.image(photo).resize((wide, high)))
    x, y, z = inside.project(points, inside.opened(cam)[0], wide, high)
    there = (z > .05) & (x > .5) & (y > .5) & (x < wide - .5) & (y < high - .5)
    return sides.sampled(photo, np.where(there, x - .5, 0), np.where(there, y - .5, 0)), there


def sheet(pictures, box):
    """The draft of an open place, green where no picture shows it. pictures: [(photo, camera, walls)], the photo first"""
    eye = inside.opened(pictures[0][1])[0]
    points = _reached(eye[:3], _ways(WIDE) @ inside.facing(eye[3], 0), (box or {}).get("ball"))
    draft, seen = _shown(*pictures[0][:2], points)
    for photo, cam, *_ in pictures[1:]:
        more, there = _shown(photo, cam, points)
        both = seen & there
        if both.any():
            more = more * np.clip(np.median(draft[both], 0) / np.maximum(np.median(more[both], 0), 1), .6, 1.6)
        draft, seen = np.where(seen[..., None], draft, more), seen | there
    draft = np.where(seen[..., None], draft, np.float32(EMPTY))
    return np.concatenate([draft[:, -MORE:], draft, draft[:, :MORE]], 1)


def _edges(picture):
    return nd.gaussian_filter(nd.gaussian_gradient_magnitude(picture.mean(-1), 1), 1)


def _moved(painted, draft):
    """By how many pixels the photo of the draft was painted too far to the right and too low."""
    seen = nd.binary_erosion(np.abs(draft - EMPTY).max(-1) > 60, iterations=6)
    y, x = np.nonzero(seen[OFF:-OFF, OFF:-OFF])
    if not len(y):
        return 0, 0
    y, x = y[::5] + OFF, x[::5] + OFF
    was, now = _edges(draft)[y, x], _edges(painted)
    return max(((across, down) for down in range(-OFF, OFF + 1) for across in range(-OFF, OFF + 1)), key=lambda by: np.corrcoef(was, now[y + by[1], x + by[0]])[0, 1])


def closed(painted, draft):
    """The painted sheet as a panorama whose middle is ahead. Its ends show the same and go over into each other. The model moves the photo by up to two degrees, so it is turned back to where its camera looks."""
    across, down = _moved(painted, draft)
    part = np.linspace(0, 1, 2 * MORE, dtype=np.float32)[:, None]
    ends = painted[:, :2 * MORE] * part + painted[:, -2 * MORE:] * (1 - part)
    whole = np.concatenate([ends[:, MORE:], painted[:, 2 * MORE:-2 * MORE], ends[:, :MORE]], 1)
    return nd.shift(np.roll(whole, -across, 1), (-down, 0, 0), order=0, mode="nearest")
