import io

import numpy as np
import pytest
from PIL import Image, ImageDraw

KEYS = [0, 69, 6, 8, 41, 5, 7, 62, 10, 12, 14, 9, 11, 13]  # of the pose model
LINKS = [(1, 0), (1, 2), (2, 3), (3, 4), (1, 5), (5, 6), (6, 7), (8, 9), (9, 10), (11, 12), (12, 13)]
JOINTS = np.array([[0, 1.5, .1], [0, 1.4, 0], [-.18, 1.35, 0], [-.3, 1.1, 0], [-.4, .9, .1], [.18, 1.35, 0], [.3, 1.1, 0], [.4, .9, .1],
                   [-.1, .9, 0], [-.11, .5, 0], [-.12, .1, 0], [.1, .9, 0], [.11, .5, 0], [.12, .1, 0]])


def person(joints):
    """A body of points around the bones, with a rig that has one joint for each joint of the pose and a root in the hips."""
    rig = np.concatenate([joints[[8, 11]].mean(0)[None], joints])
    parents = np.array([-1, 2, 0, 2, 3, 4, 2, 6, 7, 0, 9, 10, 0, 12, 13])
    points, who = [], []
    ring = [(np.cos(a), np.sin(a)) for a in np.linspace(0, 2 * np.pi, 8, endpoint=False)]
    for a, b in [*LINKS, (1, 1)]:
        for t in np.linspace(0, 1, 6):
            for c, s in ring:
                points.append(joints[a] * (1 - t) + joints[b] * t + (.05 * c, 0, .05 * s))
                who.append(0 if a == 1 and b != 0 else a + 1)
    top = joints[0] + (0, .2, -.1)
    for ankle in (10, 13):
        points.append(joints[ankle] - (0, .1, 0))
        who.append(ankle + 1)
    points += [top + (dx, 0, 0) for dx in (-.08, .08)]
    who += [2, 2]
    points = np.array(points)
    skin = np.array(who), np.arange(len(points)), np.ones(len(points))
    keys = np.full((70, 3), 9.)
    keys[KEYS] = joints
    return points, keys, rig, parents, skin


def seen(joints, turn=0.):
    points, keys, *_ = person(joints)
    c, s = np.cos(turn), np.sin(turn)
    look = np.array([[c, 0, s], [0, -1, 0], [s, 0, -c]])
    return {"pred_vertices": points @ look.T, "pred_keypoints_3d": keys @ look.T, "pred_cam_t": np.array([0, 0, 40.])}


@pytest.fixture
def body(pack):
    return pack.body


def make(body, views):
    points, keys, rig, parents, skin = person(JOINTS)
    return body.mannequin(views, points, keys, rig, parents, skin, np.array([[0, 1, 2], [1, 2, 3]]))


def lengths(joints):
    joints = np.array(joints)
    return {pair: np.linalg.norm(joints[pair[0]] - joints[pair[1]]) for pair in LINKS}


def test_the_views_of_a_sheet_are_found_from_left_to_right(body):
    sheet = Image.new("RGB", (900, 400), "#dddddd")
    pen = ImageDraw.Draw(sheet)
    for x in (100, 400, 700):
        pen.rectangle((x, 40, x + 80, 360), fill="navy")
    pen.rectangle((250, 300, 280, 330), fill="navy")  # a small mark is nobody
    assert [b[0] for b in body.views(sheet)] == [100, 400, 700]
    pages = body.cut(sheet)
    assert len(pages) == 3 and len({p.size for p in pages}) == 1
    assert len(body.cut(Image.new("RGB", (300, 200), "white"))) == 1


def test_an_ordinary_body_stays_as_it_is(body):
    joints, _ = make(body, [seen(JOINTS)])
    for pair, n in lengths(JOINTS).items():
        assert lengths(joints)[pair] == pytest.approx(n, rel=.03)


def test_short_legs_of_a_drawing_make_short_legs(body):
    drawn = JOINTS.copy()
    drawn[[9, 12], 1], drawn[[10, 13], 1] = .7, .5
    joints, _ = make(body, [seen(drawn)])
    usual, short = lengths(make(body, [seen(JOINTS)])[0]), lengths(joints)
    assert short[8, 9] / short[2, 3] < .6 * usual[8, 9] / usual[2, 3]


def test_only_views_from_the_front_and_the_back_are_measured(body):
    front = make(body, [seen(JOINTS)])[0]
    assert np.allclose(make(body, [seen(JOINTS), seen(JOINTS, np.pi / 2), seen(JOINTS, np.pi)])[0], front, atol=.02)


def test_the_file_keeps_the_points_and_what_they_follow(body):
    joints, file = make(body, [seen(JOINTS)])
    data = Image.open(io.BytesIO(file)).tobytes()
    n, faces = np.frombuffer(data[:8], "<u4")
    points = np.frombuffer(data, "<i2", n * 3, 8).reshape(-1, 3) / 1e4
    at = 8 + n * 6 + faces * 6
    parts, weights = (np.frombuffer(data, "u1", n * 3, at + k * n * 3).reshape(-1, 3) for k in (0, 1))
    assert faces == 2 and np.ptp(points[:, 1]) == pytest.approx(1.7, abs=.001) and points[:, 1].min() == pytest.approx(0, abs=.001)
    hand = np.argmin(np.linalg.norm(points - joints[4], axis=1))
    assert parts[hand][0] == 4 and weights[hand][0] == 255
    assert (abs(weights.astype(int).sum(1) - 255) <= 1).all()
