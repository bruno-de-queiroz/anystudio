"""Small made-up material for the tests: clips, pictures, films and a room. No models and no real footage."""
import io
import json
import math
from fractions import Fraction

import av
import numpy as np
from PIL import Image, ImageDraw

RATE = 48000


def png(color=(120, 90, 60), size=(160, 90)):
    out = io.BytesIO()
    Image.new("RGB", size, color).save(out, "PNG")
    return out.getvalue()


def sheet(skin=(200, 150, 120), dress=(60, 60, 140)):
    """A character sheet: front, side and back, on a plain light background."""
    im = Image.new("RGB", (672, 384), (225, 225, 224))
    d = ImageDraw.Draw(im)
    for x, w in ((112, 60), (336, 34), (560, 60)):
        d.rectangle((x - w / 2, 90, x + w / 2, 350), fill=dress)
        d.ellipse((x - 24, 40, x + 24, 96), fill=skin)
    out = io.BytesIO()
    im.save(out, "PNG")
    return out.getvalue()


def prop_sheet():
    """A prop sheet: front, side, back and top above, two other forms below."""
    im = Image.new("RGB", (672, 384), (225, 225, 224))
    d = ImageDraw.Draw(im)
    for x, w in ((90, 70), (250, 30), (410, 70), (570, 90)):
        d.rectangle((x - w / 2, 40, x + w / 2, 150), fill=(150, 60, 60))
    for x in (180, 480):
        d.rectangle((x - 70, 270, x + 70, 330), fill=(150, 60, 60))
    out = io.BytesIO()
    im.save(out, "PNG")
    return out.getvalue()


def clip(path, seconds=1.0, color=(200, 30, 30), tone=440, size=(96, 56), fps=24):
    """One flat colour and one steady tone. color may be a function of the picture's number."""
    with av.open(str(path), "w", format="mp4") as box:
        video = box.add_stream("libx264", rate=fps, options={"crf": "12", "preset": "ultrafast"})
        video.width, video.height, video.pix_fmt = *size, "yuv420p"
        sound = None
        if tone:
            sound = box.add_stream("aac", rate=RATE)
            sound.layout = "stereo"
        for n in range(round(seconds * fps)):
            c = color(n) if callable(color) else color
            f = av.VideoFrame.from_ndarray(np.full((size[1], size[0], 3), c, np.uint8), format="rgb24")
            f.pts, f.time_base = n, Fraction(1, fps)
            for p in video.encode(f):
                box.mux(p)
        for p in video.encode(None):
            box.mux(p)
        if sound:
            wave = .4 * np.sin(2 * np.pi * tone * np.arange(round(seconds * RATE)) / RATE).astype(np.float32)
            for at in range(0, len(wave), 1024):
                part = np.ascontiguousarray(np.stack([wave[at:at + 1024]] * 2))
                f = av.AudioFrame.from_ndarray(part, format="fltp", layout="stereo")
                f.sample_rate, f.pts, f.time_base = RATE, at, Fraction(1, RATE)
                for p in sound.encode(f):
                    box.mux(p)
            for p in sound.encode(None):
                box.mux(p)
    return str(path)


def watch(path):
    """Every picture of a video as RGB, and its sound."""
    with av.open(str(path)) as src:
        pictures = [f.to_ndarray(format="rgb24") for f in src.decode(video=0)]
    parts = []
    with av.open(str(path)) as src:
        if src.streams.audio:
            parts = [f.to_ndarray() for f in src.decode(audio=0)]
    return np.stack(pictures), np.concatenate(parts, 1) if parts else np.zeros((2, 0))


# ---------- films as the app saves them

def frame(id, **more):
    return {"id": id, "img": None, "dur": 3, "script": "", "action": "", "chars": [], "refs": [], "skip": [], "sc": 1,
            "d": {"art": {}, "photo": {}, "sound": {}}, "old": False, "cam": {"yaw": 0, "pitch": 8, "dist": 5.2, "lens": 35},
            "marks": [], "says": "", "done": False, **more}


def scene(id, head="INT. ROOM - DAY", **more):
    return {"id": id, "refs": [], "d": {"director": {"head": head}, "art": {}, "photo": {}, "sound": {}}, **more}


def film(frames=(), scenes=None, **more):
    return {"v": 1, "film": {"format": "16:9", "q": "Draft"}, "scenes": scenes or [scene(1)], "frames": list(frames),
            "trans": {}, "assets": [], "empty": [], **more}


# ---------- a room seen by a camera 1.2 m above the floor, looking straight at the back wall

WIDE, HIGH, FOV = 160, 90, 70
FOCAL = .5 * WIDE / math.tan(math.radians(FOV) / 2)
ANSWER = json.dumps([
    {"type": "person", "name": "Mara", "look": "short dark hair, rust jacket", "box": [420, 330, 580, 1000]},
    {"type": "place", "name": "Old room", "look": "bare walls", "box": [0, 0, 1000, 1000]},
    {"type": "object", "name": "Lantern", "look": "small brass lamp", "box": [440, 600, 480, 660]},
    {"type": "window", "name": "window", "box": [560, 300, 700, 480]},
    {"type": "furniture", "name": "crate", "box": [680, 600, 860, 900]},
])


def room(crate=True):
    """points (x right, y down, z forward, metres), normals and a picture, as the room model gives them."""
    x, y = np.meshgrid(np.arange(WIDE) - WIDE / 2, np.arange(HIGH) - HIGH / 2)
    ray = np.stack([x / FOCAL, y / FOCAL, np.ones_like(x, float)], -1)
    with np.errstate(divide="ignore", invalid="ignore"):
        far = np.stack([np.where(ray[..., 0] > 0, 2.5, -2.5) / ray[..., 0], np.where(ray[..., 1] > 0, 1.2, -1.6) / ray[..., 1], 4 / ray[..., 2]], -1)
        far = np.where(np.isfinite(far) & (far > 0), far, np.inf)
        side, t = far.argmin(-1), far.min(-1)
        if crate:
            a, b = np.array([1., .4, 2.4]) / ray, np.array([1.7, 1.2, 3.1]) / ray
            near, away = np.minimum(a, b).max(-1), np.maximum(a, b).min(-1)
            hit = (near < away) & (near > 0) & (near < t)
            t = np.where(hit, near, t)
            side = np.where(hit, 2, side)
    normal = np.zeros((HIGH, WIDE, 3), np.float32)
    for axis in range(3):
        normal[..., axis] = np.where(side == axis, -np.sign(ray[..., axis]), 0)
    image = np.full((HIGH, WIDE, 3), .35, np.float32)
    image[27:43, 90:112] = 1  # the window
    return (ray * t[..., None]).astype(np.float32), normal, image


def person(x=0., z=3., turned=0.):
    """Fourteen joints of somebody who stands on that floor. turned: degrees, 0 looks at the camera."""
    up = [1.55, 1.4, 1.38, 1.1, .85, 1.38, 1.1, .85, .92, .5, .06, .92, .5, .06]
    out = [0, 0, -.18, -.25, -.27, .18, .25, .27, -.1, -.1, -.1, .1, .1, .1]
    a = math.radians(turned)
    return np.array([[x + o * math.cos(a), 1.2 - u, z + o * math.sin(a)] for o, u in zip(out, up)])


class Tensor(np.ndarray):
    """Just enough of a torch tensor for the nodes."""

    def cpu(self):
        return self

    def numpy(self):
        return np.asarray(self)


def tensor(a):
    return np.asarray(a).view(Tensor)


def seen(joints, people=None):
    """What the pose and room nodes hand to AnyStudioFound."""
    points, normal, image = room()
    poses = []
    for p in people if people is not None else [person()]:
        keys = np.zeros((70, 3))
        keys[joints] = p - np.array([0, 0, 3.])
        poses.append({"pred_keypoints_3d": keys, "pred_cam_t": np.array([0, 0, 3.])})
    lens = np.eye(3) * FOCAL / WIDE
    return {"frames": [poses]}, {"points": tensor(points[None]), "normal": tensor(normal[None]), "image": tensor(image[None]), "intrinsics": tensor(lens[None])}


def floor_plan(path):
    """A flat of 10 x 6 m, 100 pixels to the metre: a big room on the left with a window in the wall below, a small one on the right, a door between them."""
    from PIL import Image, ImageDraw
    im = Image.new("RGB", (1100, 700), "white")
    d = ImageDraw.Draw(im)
    d.rectangle((50, 50, 1050, 650), fill="black")
    d.rectangle((75, 75, 1025, 625), fill="white")
    d.rectangle((300, 625, 500, 650), fill="white")  # the window: a gap with thin lines
    for y in (625, 637, 650):
        d.line((300, y, 500, y), fill=(110, 110, 110), width=2)
    d.rectangle((700, 75, 710, 625), fill="black")
    d.rectangle((700, 300, 710, 390), fill="white")  # the door
    for x in range(200, 290, 12):  # a word whose letters touch
        d.rectangle((x, 300, x + 6, 330), fill="black")
    d.rectangle((200, 313, 290, 317), fill="black")
    d.line((100, 100, 600, 600), fill=(220, 20, 20), width=12)  # a note in red
    d.rectangle((400, 100, 600, 200), outline=(170, 170, 170), width=2)  # a table
    im.save(path)


def placed():
    """Mara and a lamp in a room that has a picture, as format 1: they belong to the film, not to the frame."""
    data = film([frame(1, img="frames/a.png", script="Mara listens.", ask="Mara is cooking.", cam={"yaw": 30, "pitch": 12, "dist": 4, "lens": 35}),
                 frame(2, img="frames/b.png", chars=["Mara"]), frame(3, img="frames/c.png", sc=2)],
                [scene(1), scene(2, "EXT. STREET - NIGHT")], trans={"1": {"text": "Whip pan", "len": 1}},
                assets=[{"t": "Character", "n": "Mara", "i": "characters/mara/sheet.png", "look": "Brown hair, 165 cm tall"},
                        {"t": "Prop", "n": "Lamp", "i": "props/lamp.png"}, {"t": "Background", "n": "Flat", "i": "backgrounds/flat.png"}])
    data["film"]["refs"] = ["Mara", "Lamp"]
    data["scenes"][0]["d"]["art"] = {"set": "Flat"}
    files = {f"frames/{n}.png": png() for n in "abc"}
    return data, {**files, "characters/mara/sheet.png": sheet(), "props/lamp.png": png(), "backgrounds/flat.png": png(size=(1376, 736))}
