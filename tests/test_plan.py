"""The plan of a room: its panorama without grain and light, for the model that paints a frame in it."""
import numpy as np
from PIL import Image
from scipy import ndimage as nd

SIDES = {"wall": [0, 0, 1, .4], "floor": [0, .4, 1, .7], "ceiling": [0, .7, 1, 1]}


def room():
    a = np.zeros((500, 400, 3), np.float32)
    a[:200], a[200:350], a[350:] = (90, 140, 130), (170, 120, 70), (190, 170, 140)
    a[:200, 20::40] -= 30  # the joints of its boards
    a[405:425] = 70, 45, 30  # a beam
    light = np.zeros((500, 400))
    light[120:170, 250:330] = 130
    a += nd.gaussian_filter(light, 18)[..., None] * .5
    a += nd.gaussian_filter(np.random.default_rng(3).normal(0, 16, (500, 400)), .8)[..., None]
    a[60:100, 130:155] = 150, 90, 40  # a picture on the wall
    a[66:94, 136:149] = 240, 230, 210
    a[30:120, 300:360] += 9  # a door, nearly as light as its wall
    a[30:120, [300, 301, 358, 359]] = a[[30, 31, 118, 119], 300:360] = 40, 90, 80
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))


def test_a_plan_has_plain_surfaces_and_everything_else(pack):
    before = np.asarray(room()).astype(float)
    after = np.asarray(pack.plan.plain(room(), SIDES)).astype(float)
    bare = np.s_[110:195, 222:258]
    assert before[bare].std(0).max() > 6 and after[bare].std(0).max() < 2, "no grain and no patch of light"
    assert after[220:340, 10:390].std((0, 1)).max() < 2
    assert np.abs(after[70:90, 138:147] - (240, 230, 210)).mean() < 6, "the picture on the wall stays"
    assert np.abs(after[40:60, 335:338].mean((0, 1)) - before[40:60, 335:338].mean((0, 1))).max() < 4 < np.abs(after[40:60, 335:338].mean((0, 1)) - (90, 140, 130)).max(), "what has an outline stays"
    assert np.abs(after[409:421] - (70, 45, 30)).mean() < 12, "the beam stays"
    assert np.abs(after[380:395].mean((0, 1)) - after[440:480].mean((0, 1))).max() < 3
    assert (after[20:190, 30].mean(0) - after[20:190, 20].mean(0)).min() > 15, "the boards stay"


def test_a_thing_in_another_hue_stays_though_half_its_border_is_soft(pack):
    def planned(colour):
        a = np.full((200, 600, 3), (137, 121, 96), np.float32)
        part = np.zeros((200, 600))
        part[60:190, 200:280] = 1
        soft, hard = nd.gaussian_filter(part, 2.6), nd.gaussian_filter(part, .8)
        a += np.where(np.arange(600) < 236, soft, hard)[..., None] * (np.float32(colour) - a)
        after = np.asarray(pack.plan.plain(Image.fromarray(a.astype(np.uint8)), {"wall": [0, 0, 1, 1]})).astype(float)
        return np.abs(after[100:150, 220:260].mean((0, 1)) - after[100:150, 50:150].mean((0, 1))).max()
    assert planned((110, 75, 35)) > 40, "a wooden door in a stone wall"
    assert planned((92, 81, 64)) < 6, "a shadow"


def test_the_plan_of_an_open_place_has_no_grain_but_all_edges(pack):
    a = np.zeros((200, 400, 3), np.float32)
    a[:100], a[100:] = (90, 140, 200), (120, 90, 60)
    a[60:130, 200:212] = 240, 240, 230  # a post
    a += nd.gaussian_filter(np.random.default_rng(3).normal(0, 20, (200, 400)), .8)[..., None]
    after = np.asarray(pack.plan.plain(Image.fromarray(a.clip(0, 255).astype(np.uint8)), {})).astype(float)
    assert after[10:90, 10:190].std((0, 1)).max() * 2 < a[10:90, 10:190].std((0, 1)).max()
    assert after[80, 206, 0] - after[80, 190, 0] > 110 and after[90, 50, 2] - after[110, 50, 2] > 110
