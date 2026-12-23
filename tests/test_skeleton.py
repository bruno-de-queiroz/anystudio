"""The pose lines for the ControlNet."""
import json

import numpy as np
import pytest


@pytest.fixture(scope="module")
def skeleton(pack):
    return pack.skeleton


def body(x):
    return [[x + 10 * (i % 3), 20 + 9 * i] for i in range(18)]


def test_people_settle_into_their_pose(skeleton):
    film = skeleton.film(json.dumps([{"to": body(150), "from": body(60)}]), 320, 240)
    assert film.shape == (skeleton.FRAMES, 240, 320, 3) and film.dtype == np.float32 and 0 <= film.min() and film.max() == 1
    middle = [np.nonzero(f.max(2))[1].mean() for f in film]
    assert middle[0] < 80 < 150 < middle[skeleton.STILL] and middle == sorted(middle)
    assert (film[skeleton.STILL] == film[-1]).all(), "the pose is held at the end"


def test_the_node_gives_comfyui_the_same_pictures(pack, skeleton, monkeypatch):
    import sys
    import types
    monkeypatch.setitem(sys.modules, "torch", types.SimpleNamespace(from_numpy=lambda a: a))
    text = json.dumps([{"to": body(150), "from": body(60)}])
    assert (pack.AnyStudioSkeleton().draw(text, 320, 240)[0] == skeleton.film(text, 320, 240)).all()


def test_what_is_turned_away_is_not_drawn(skeleton):
    pose = {"to": body(150), "from": body(150)}
    nose = tuple(int(v) for v in pose["to"][0][::-1])
    seen = lambda hide: skeleton.draw(skeleton.read(json.dumps([{**pose, "hide": hide}])), 320, 240, 1).getpixel(nose[::-1])
    assert seen([]) == skeleton.COLORS[0] and seen([0]) == (0, 0, 0)


@pytest.mark.parametrize("text", ["nothing", '[{"to": [[1, 2]], "from": [[1, 2]]}]', '[{"to": []}]', json.dumps([{"to": [[float("nan"), 1]] * 18, "from": [[1, 1]] * 18}])])
def test_a_broken_pose_is_refused(skeleton, text):
    with pytest.raises((ValueError, KeyError)):
        skeleton.read(text)
