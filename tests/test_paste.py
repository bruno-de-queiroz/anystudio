"""A picture that a model painted again may be zoomed and moved a little. It is put back where it was."""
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


@pytest.mark.parametrize("shift", [(0, 0), (22, -14)])
def test_a_moved_picture_is_moved_back(paste, shift):
    im = place()
    moved = Image.new("RGB", im.size, (205, 195, 180))
    moved.paste(im, shift)
    off = np.abs(np.asarray(paste.aligned(im, moved), dtype=int) - np.asarray(im, dtype=int))[40:-40, 40:-40]
    assert off.mean() < 2
