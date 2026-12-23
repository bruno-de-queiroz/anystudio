"""Putting somebody who was painted into a part back into the whole picture."""
import numpy as np
import pytest
from PIL import Image, ImageDraw


@pytest.fixture(scope="module")
def paste(pack):
    return pack.paste


def place():
    im = Image.new("RGB", (900, 600), (205, 195, 180))
    d = ImageDraw.Draw(im)
    d.rectangle((0, 430, 900, 600), fill=(140, 110, 85))
    for x in range(40, 900, 110):
        d.rectangle((x, 60 + x % 90, x + 55, 170 + x % 70), fill=(90 + x % 100, 95, 110), outline=(30, 30, 30))
    return im


PART, BOX = (250, 100, 650, 500), (.25, .1, .75, 1)


def painted(im, shift=(0, 0), extra=False):
    """The part with somebody in it, a little moved and darker, as models give it back."""
    p = im.crop(PART).resize((1000, 1000), Image.LANCZOS)
    d = ImageDraw.Draw(p)
    d.ellipse((440, 220, 560, 350), fill=(230, 190, 160))
    d.rectangle((420, 350, 580, 900), fill=(30, 30, 60))
    if extra:
        d.rectangle((10, 500, 90, 900), fill=(200, 20, 20))
    out = Image.new("RGB", p.size, (205, 195, 180))
    out.paste(p, shift)
    return Image.fromarray(np.clip(np.asarray(out, dtype=np.int16) - 6, 0, 255).astype(np.uint8))


@pytest.mark.parametrize("shift", [(0, 0), (22, -14)])
def test_only_the_person_is_new(paste, shift):
    im = place()
    out = np.asarray(paste.paste(im, painted(im, shift), PART, BOX), dtype=int)
    new = np.abs(out - np.asarray(im, dtype=int)).max(2)
    assert out[330, 450].tolist() == pytest.approx([30, 30, 60], abs=9), "she is there, in the light of the place"
    assert new[:, :380].max() == 0 and new[:, 520:].max() == 0 and new[:100].max() == 0, "everything else is as it was, pixel by pixel"


def test_somebody_who_should_not_be_there_is_left_out(paste):
    im = place()
    out = np.asarray(paste.paste(im, painted(im, extra=True), PART, BOX), dtype=int)
    assert np.abs(out - np.asarray(im, dtype=int))[:, :300].max() == 0


def test_nothing_painted_changes_nothing(paste):
    im = place()
    same = im.crop(PART).resize((1000, 1000), Image.LANCZOS)
    assert np.abs(np.asarray(paste.paste(im, same, PART, BOX), dtype=int) - np.asarray(im, dtype=int)).max() == 0


class Tensor:
    def __init__(self, a):
        self.a = a

    def __getitem__(self, i):
        return Tensor(self.a[i])

    def cpu(self):
        return self

    def numpy(self):
        return self.a


def test_a_figure_is_laid_over_the_part(paste):
    around = np.ones((1, 10, 10), np.float32)
    around[0, 3:7, 3:7] = 0
    figure = paste.picture(Tensor(np.ones((1, 10, 10, 3), np.float32)))
    out = np.asarray(paste.over(Image.new("RGB", (10, 10)), figure, Tensor(around)))
    assert out[5, 5].tolist() == [255] * 3 and out[0, 0].tolist() == [0] * 3


def figure():
    """The grey figure on nothing, and what LoadImage makes of the nothing."""
    im = Image.new("RGBA", (1000, 1000), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse((440, 220, 560, 350), fill=(155, 156, 161, 255))
    d.rectangle((420, 350, 580, 600), fill=(215, 215, 217, 255))
    d.rectangle((420, 600, 580, 900), fill=(112, 112, 116, 255))
    return im.convert("RGB"), Tensor(1 - np.asarray(im)[None, ..., 3] / 255.)


def left(paste, beside):
    """The figure is still there, a little darker; beside: the person was painted next to it."""
    im, (fig, around) = place(), figure()
    p = paste.over(im.crop(PART).resize((1000, 1000), Image.LANCZOS), fig, around)
    p = Image.fromarray((np.asarray(p) * .85).astype(np.uint8))
    if beside:
        ImageDraw.Draw(p).rectangle((490, 200, 660, 920), fill=(30, 30, 60))
    return p


def test_a_figure_left_standing_is_seen(paste):
    im, (fig, around) = place(), figure()
    share = lambda p: paste.left_over(im, p, PART, fig, around)
    assert share(painted(im)) < .03 and share(painted(im, (22, -14))) < .03
    assert share(left(paste, True)) > .1 and share(left(paste, False)) > .5


def test_it_is_painted_again_only_when_the_figure_was_left(pack, paste, monkeypatch):
    shares = {"bad": .9, "half": .3, "good": 0.}
    monkeypatch.setattr(paste, "picture", lambda t: t)
    monkeypatch.setattr(paste, "tensor", lambda t: t)
    monkeypatch.setattr(paste, "left_over", lambda whole, p, part, figure, around: shares[p])
    monkeypatch.setattr(paste, "paste", lambda whole, p, part, box: p)
    node = pack.AnyStudioPaste()
    a = ("whole",), dict(left=0, top=0, right=9, bottom=9, box="0,0,1,1", figure="f", around="a")
    ask = lambda p, **more: node.check_lazy_status(*a[0], p, **a[1], **more)
    assert ask("good", again=None, again2=None) == [] == ask("bad"), "good at once, or no other try there"
    assert ask("bad", again=None, again2=None) == ["again"]
    assert ask("bad", again="half", again2=None) == ["again2"] and ask("bad", again="good", again2=None) == []
    assert node.put(*a[0], "bad", **a[1], again="half", again2="bad") == ("half",), "the best of them"
    assert node.put(*a[0], "bad", **a[1], again="good") == ("good",) and node.put(*a[0], "bad", **a[1]) == ("bad",)


def test_people_keep_their_shadow_and_the_place_stays(paste):
    im = place()
    now = im.copy()
    now.paste(painted(im).resize((400, 400), Image.LANCZOS), PART[:2])
    a = np.asarray(now, dtype=np.float32)
    yy, xx = np.mgrid[:600, :900]
    a *= (1 - .45 * np.exp(-(((xx - 520) / 60) ** 2 + ((yy - 470) / 14) ** 2)))[..., None]  # a soft shadow beside the feet
    box = (350 / 900, 110 / 600, 550 / 900, 500 / 600)
    out = np.asarray(paste.settle(im, Image.fromarray(a.astype(np.uint8)), [box]), dtype=int)
    was = np.asarray(im, dtype=int)
    assert np.abs(out[300, 450] - (24, 24, 54)).max() < 12, "she is there"
    assert out[472, 530].sum() < was[472, 530].sum() * .85, "with her shadow"
    assert np.abs(out[:, :200] - was[:, :200]).max() <= 1 and np.abs(out[:, 760:] - was[:, 760:]).max() <= 1, "and the rest as before"


def test_the_first_whole_picture_without_a_figure_is_taken(pack, paste, monkeypatch):
    class Shot(str):
        shape = (1, 736, 1376, 3)
    shares, parts = {"bad": .9, "half": .3, "good": 0.}, []
    monkeypatch.setattr(paste, "picture", lambda t: t)
    monkeypatch.setattr(paste, "left_over", lambda whole, p, part, figure, around: parts.append(part) or shares[p])
    node, a = pack.AnyStudioBest(), dict(image=Shot("whole"), figure="f", around="a")
    assert node.check_lazy_status(painted="good", again=None, again2=None, **a) == []
    assert node.check_lazy_status(painted="bad", again=None, again2=None, **a) == ["again"]
    assert node.best(painted="bad", again="half", again2="bad", **a) == ("half",) and node.best(painted="bad", **a) == ("bad",)
    assert set(parts) == {(0, 0, 1376, 736)}
