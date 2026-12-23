"""Join rendered clips into one film. Each clip is cut to its storyboard length, played at its speed, and led into the next one."""
import os
from fractions import Fraction

import av
import numpy as np

FPS, RATE = 24, 48000
STEP = 12  # speeds are given this many times a second of the clip
EFFECTS = ("dissolve", "wipe", "black", "white")
OVERLAP = ("dissolve", "wipe")  # both clips are seen at once, so the film gets shorter


class Clip:
    """Where one clip lies in the film, in seconds, and which moment of it is seen when."""

    def __init__(self, path, seconds, speed=None, effect=None, length=0.0):
        self.path, self.seconds = path, float(seconds)
        self.t = self.out = None
        if speed:
            n = max(2, round(self.seconds * STEP) + 1)
            v = np.clip(np.interp(np.linspace(0, len(speed) - 1, n), np.arange(len(speed)), np.asarray(speed, np.float64)), .25, 4)
            self.t = np.linspace(0, self.seconds, n)
            self.out = np.concatenate([[0], np.cumsum((1 / v[1:] + 1 / v[:-1]) / 2 * np.diff(self.t))])
        self.length = float(self.out[-1]) if speed else self.seconds
        self.effect, self.over = effect if effect in EFFECTS else None, max(0.0, float(length))
        self.start = self.end = 0.0

    def source(self, at):
        """The moment in the clip that is seen `at` seconds after it begins in the film."""
        return at if self.t is None else np.interp(at, self.out, self.t)


def plan(clips):
    """Put the clips one after another. An effect takes at most half of either clip."""
    at = 0.0
    for i, c in enumerate(clips):
        c.start, c.end = at, at + c.length
        if i == len(clips) - 1 or not c.over:
            c.effect = None
        if c.effect:
            c.over = min(c.over, c.length / 2, clips[i + 1].length / 2)
        at = c.end - (c.over if c.effect in OVERLAP else 0)
    return clips


def join(clips, width, height, out):
    """clips: [(path, seconds)] or [Clip]"""
    clips = plan([c if isinstance(c, Clip) else Clip(*c) for c in clips])
    tmp = out + ".part.mp4"
    try:
        with av.open(tmp, "w", options={"movflags": "faststart"}) as box:
            video = box.add_stream("libx264", rate=FPS, options={"crf": "17", "preset": "medium"})
            video.width, video.height, video.pix_fmt = width, height, "yuv420p"
            sound = box.add_stream("aac", rate=RATE)
            sound.layout = "stereo"
            tail, rest, sent = {}, np.zeros((2, 0), np.float32), 0
            for i, c in enumerate(clips):
                before, after = clips[i - 1] if i else None, clips[i + 1] if i < len(clips) - 1 else None
                hold = after.start if c.effect in OVERLAP else c.end  # from here on the next clip is seen too
                keep = {}
                for n, frame in _pictures(c, width, height):
                    if n in tail:
                        frame = _mix(tail.pop(n), frame, before.effect, (n - round(before.end * FPS - before.over * FPS) + .5) / max(1, before.over * FPS))
                    if n >= round(hold * FPS):
                        keep[n] = frame
                        continue
                    _put(box, video, _faded(frame, n / FPS, before, c), n)
                tail = keep
                rest = _add(rest, sent, _voice(c, before), round(c.start * RATE))
                ready = round(hold * RATE) - sent
                if after:
                    ready -= ready % 1024
                sent = _say(box, sound, rest[:, :ready], sent)
                rest = rest[:, ready:]
            for stream in (video, sound):
                for packet in stream.encode(None):
                    box.mux(packet)
        os.replace(tmp, out)
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)
    return round(clips[-1].end * FPS) / FPS


def _pictures(c, width, height):
    """(number in the film, picture) for every film frame of this clip. A clip that is too short holds its last picture."""
    first, end = round(c.start * FPS), round(c.end * FPS)
    n, k, last = first, -1, None
    want = lambda n: int(np.floor(float(c.source((n - first) / FPS)) * FPS + 1e-6))
    with av.open(c.path) as src:
        for frame in src.decode(video=0):
            if n >= end:
                break
            k += 1
            if want(n) > k and last is not None:
                continue  # fast motion leaves this one out
            last = frame.reformat(width, height, "yuv420p")
            while n < end and want(n) <= k:
                yield n, last
                n += 1
    if last is None:
        raise ValueError(f"{os.path.basename(c.path)} has no picture")
    while n < end:
        yield n, last
        n += 1


def _planes(frame):
    a = frame.to_ndarray(format="yuv420p").ravel()
    w, h = frame.width, frame.height
    return a, [(0, h, w), (w * h, h // 2, w // 2), (w * h * 5 // 4, h // 2, w // 2)]


def _frame(flat, like):
    f = av.VideoFrame.from_ndarray(np.ascontiguousarray(flat.reshape(-1, like.width)), format="yuv420p")
    f.colorspace, f.color_range = like.colorspace, like.color_range
    return f


def _mix(a, b, effect, p):
    """a goes over into b. p: 0 to 1"""
    p = min(1.0, max(0.0, p))
    x, parts = _planes(a)
    y, _ = _planes(b)
    if effect == "wipe":  # from left to right, with a soft edge
        res = x.copy()
        for at, h, w in parts:
            m = np.clip((p * 1.08 - (np.arange(w) + .5) / w) / .08, 0, 1).astype(np.float32)
            s = slice(at, at + w * h)
            res[s] = (x[s].reshape(h, w) * (1 - m) + y[s].reshape(h, w) * m + .5).astype(np.uint8).ravel()
    else:
        res = (x * np.float32(1 - p) + y * np.float32(p) + .5).astype(np.uint8)
    return _frame(res, b)


def _shade(t, before, c):
    """How much of the picture is left, and what it fades to, `t` seconds into the film."""
    if c.effect in ("black", "white") and t > c.end - c.over / 2:
        return (c.end - t) / (c.over / 2), c.effect
    if before and before.effect in ("black", "white") and t < c.start + before.over / 2:
        return (t - c.start) / (before.over / 2), before.effect
    return 1, None


def _faded(frame, t, before, c):
    g, to = _shade(t, before, c)
    if to is None or g >= 1:
        return frame
    x, parts = _planes(frame)
    res = x.astype(np.float32)
    for (at, h, w), v in zip(parts, (235 if to == "white" else 16, 128, 128)):
        res[at:at + w * h] = res[at:at + w * h] * g + v * (1 - g)
    return _frame((res + .5).astype(np.uint8), frame)


def _put(box, stream, frame, n):
    frame.pts, frame.time_base = n, Fraction(1, FPS)
    frame.pict_type = 0
    for packet in stream.encode(frame):
        box.mux(packet)


def _add(rest, sent, data, at):
    """Lay data into what is not written yet, from sample `at` of the film."""
    at -= sent
    size = max(rest.shape[1], at + data.shape[1])
    res = np.zeros((2, size), np.float32)
    res[:, :rest.shape[1]] = rest
    res[:, at:at + data.shape[1]] += data
    return res


def _say(box, stream, data, at):
    for i in range(0, data.shape[1], 1024):
        part = data[:, i:i + 1024]
        f = av.AudioFrame.from_ndarray(np.ascontiguousarray(part), format="fltp", layout="stereo")
        f.sample_rate, f.pts, f.time_base = RATE, at, Fraction(1, RATE)
        at += part.shape[1]
        for packet in stream.encode(f):
            box.mux(packet)
    return at


def _voice(c, before):
    """The clip's sound at its speed, faded the way its picture is."""
    want = round(c.end * RATE) - round(c.start * RATE)
    data = _sound(c.path, round(c.seconds * RATE) if c.t is not None else want)
    if c.t is not None:
        data = _stretch(data, c, want)
    for fx, n, side in ((before.effect if before else None, before.over if before else 0, 0), (c.effect, c.over, 1)):
        if not fx:
            continue
        n = min(want, round((n if fx in OVERLAP else n / 2) * RATE))
        ramp = np.sin(np.linspace(0, np.pi / 2, n, dtype=np.float32))  # equal loudness while both are heard
        if side:
            data[:, want - n:] *= ramp[::-1]
        else:
            data[:, :n] *= ramp
    return data


def _stretch(x, c, want, size=2048, hop=1024, reach=512):
    """Faster or slower without changing the pitch: short pieces laid over each other where they fit best."""
    pad = np.pad(x, ((0, 0), (size, size * 2 + reach * 2)))
    mono = pad.mean(0)
    win = np.hanning(size + 1)[:-1].astype(np.float32)
    out, total = np.zeros((2, want + size * 2), np.float32), np.zeros(want + size * 2, np.float32)
    limit, prev = pad.shape[1] - size - reach, None
    for at in range(0, want + hop, hop):  # the middle of each piece lies on `at`
        p = int(float(c.source(min(at / RATE, c.length))) * RATE) + size - hop
        if prev is not None:
            goal = mono[prev + hop:prev + hop + size:4]
            lo = max(0, min(p, limit) - reach)
            fit = np.lib.stride_tricks.sliding_window_view(mono[lo:lo + 2 * reach + size:4], len(goal))
            score = fit @ goal / (np.sqrt((fit * fit).sum(1)) + 1e-6)
            p = lo + 4 * int(score.argmax())
        p = max(0, min(p, limit))
        out[:, at:at + size] += pad[:, p:p + size] * win
        total[at:at + size] += win
        prev = min(p, limit - hop)
    return (out / np.maximum(total, 1e-3))[:, hop:hop + want]


def _sound(path, want):
    """Exactly `want` stereo samples, with a 5 ms fade at both ends so hard cuts don't click."""
    parts = []
    with av.open(path) as src:
        if src.streams.audio:
            shape = av.AudioResampler(format="fltp", layout="stereo", rate=RATE)
            for frame in src.decode(audio=0):
                parts += [f.to_ndarray() for f in shape.resample(frame)]
            parts += [f.to_ndarray() for f in shape.resample(None)]
    data = np.concatenate(parts, axis=1)[:, :want] if parts else np.zeros((2, 0), np.float32)
    n = min(240, data.shape[1] // 2)
    if n:
        ramp = np.linspace(0, 1, n, dtype=np.float32)
        data = data.copy()
        data[:, :n] *= ramp
        data[:, -n:] *= ramp[::-1]
    return np.pad(data, ((0, 0), (0, want - data.shape[1]))).astype(np.float32)
