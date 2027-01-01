"""The plan of a place: its panorama with plain surfaces. A panorama has few pixels for a wall, and a model that paints a frame from it takes the enlarged grain for the real one."""
import numpy as np
from PIL import Image
from scipy import ndimage as nd

from .sides import INK, PAPER, image, pixels

GRAIN = 6  # how much the grain of a surface differs from its surroundings
STROKES = 22  # the same for the ground, the sea and the sky of an open place
DIFFERS = 34, 60, 90  # how far a thing is from the colour of its surface
EDGE = 11  # how hard the border of a thing is, a patch of light has a softer one
HARD = .7, .45  # how much of its border is hard: of any thing, and of one in another hue, which light and shadow never have
HUE = .035  # from where on it is another one: of red, green and blue, as parts of their sum
FRAMED = .15, .8, .7  # what has an outline all around is a door or a window, not a tile or a board from the floor to the ceiling: its size in heights of the wall, and how much of a rectangle it is
JOINT = 4  # how far a joint between boards is from their colour
MARK = 14, 26  # what differs less is no part of a pattern, what differs more is


def _far(a):
    return np.abs(a).max(-1)


def _hue(colour):
    return colour / (colour.sum() + 1)


def _smooth(a, grain=GRAIN):
    """Without the grain, and with all edges."""
    near = lambda v: nd.uniform_filter(v, (5, 5, 1))
    mean = near(a)
    varies = (near(a * a) - mean * mean).sum(2, keepdims=True)
    keep = varies / (varies + 3 * grain ** 2)
    return near(keep) * a + near((1 - keep) * mean)


def _framed(hard):
    """What has an outline all around it, like a white door in a white wall."""
    out = np.zeros(hard.shape, bool)
    least, most, full = FRAMED
    lines = nd.binary_closing(np.pad(hard > EDGE, 2), np.ones((3, 3)))[2:-2, 2:-2]
    found, _ = nd.label(nd.binary_fill_holes(lines) & ~lines)
    for n, box in enumerate(nd.find_objects(found), 1):
        whole = nd.binary_fill_holes(found[box] == n)
        if min(whole.shape) > least * len(hard) and len(whole) < most * len(hard) and whole.mean() > full:
            out[box] |= whole
    return nd.binary_dilation(out, np.ones((3, 3)), 2)


def _things(flat, colour, wall):
    """Where a side shows a window, a picture, a beam or a moulding."""
    hard = nd.maximum_filter(_far(np.stack([nd.gaussian_gradient_magnitude(flat[..., k], 1) for k in range(3)], 2)), 3)
    out = _framed(hard) if wall else np.zeros(hard.shape, bool)
    for far in DIFFERS:
        spots = nd.binary_closing(np.pad(_far(flat - colour) > far, 4, mode="edge"), np.ones((3, 3)))
        found, _ = nd.label(nd.binary_opening(nd.binary_fill_holes(spots), np.ones((4, 4)))[4:-4, 4:-4])
        for n, box in enumerate(nd.find_objects(found), 1):
            box = tuple(slice(max(0, s.start - 1), s.stop + 1) for s in box)
            spot = found[box] == n
            rim = spot & ~nd.binary_erosion(spot, border_value=1)  # without the edge of the side
            other = wall and _far(_hue(np.median(flat[box][spot], 0)) - _hue(colour)) > HUE
            if rim.any() and (hard[box][rim] > EDGE).mean() > HARD[int(other)]:
                out[box] |= spot
    return nd.binary_dilation(out)


def _joints(rest, free, axis):
    """What runs straight through a whole side."""
    line = np.ma.median(np.ma.array(rest, mask=np.repeat(~free[..., None], 3, 2)), axis).filled(0)
    return np.where((free.mean(axis) > .6)[:, None] & (_far(line) > JOINT)[:, None], line, 0)


def _side(flat, colour, wall):
    flat = _smooth(flat)
    things = _things(flat, colour, wall)
    free = (~things).astype(np.float32)
    light = np.stack([nd.gaussian_filter((flat - colour)[..., k] * free, 10) for k in range(3)], 2) / (nd.gaussian_filter(free, 10)[..., None] + .01)
    rest = (flat - colour - light) * free[..., None]
    straight = _joints(rest, ~things, 1)[:, None] + _joints(rest, ~things, 0)[None]
    marks = rest - straight
    low, high = MARK
    plain = colour + straight + marks * np.clip((_far(marks) - low) / (high - low), 0, 1)[..., None]
    share = nd.gaussian_filter(things.astype(np.float32), .6)[..., None]
    return plain * (1 - share) + flat * share


def plain(panorama, sides):
    """sides: where each side of the room lies on its panorama, from 0 to 1. All walls get the same colour. An open place has no sides."""
    a = pixels(panorama)
    if not sides:
        return image(_smooth(a, STROKES))
    height, width = a.shape[:2]
    at = {name: [round(v * n) for v, n in zip(box, (width, height, width, height))] for name, box in sides.items()}
    cut = {name: a[y:low, x:right] for name, (x, y, right, low) in at.items()}
    seen = {name: side[_far(side - PAPER) > INK] for name, side in cut.items()}
    walls = np.median(np.concatenate([v for name, v in seen.items() if name not in ("floor", "ceiling")]), 0)
    for name, (x, y, right, low) in at.items():
        wall = name not in ("floor", "ceiling")
        a[y:low, x:right] = _side(cut[name], walls if wall else np.median(seen[name], 0), wall)
    return image(a)
