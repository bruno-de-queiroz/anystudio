"""Joining clips into a film: length, pictures, transitions, speed and sound."""
import os

import numpy as np
import pytest

import made

RED, BLUE = (200, 30, 30), (30, 30, 200)
SIZE = (96, 56)


@pytest.fixture(scope="module")
def film(pack):
    return pack.film


@pytest.fixture(scope="module")
def shots(tmp_path_factory):
    at = tmp_path_factory.mktemp("clips")
    return {"red": made.clip(at / "red.mp4", 2, RED), "blue": made.clip(at / "blue.mp4", 2, BLUE, 880), "mute": made.clip(at / "mute.mp4", 1, RED, None),
            "steps": made.clip(at / "steps.mp4", 2, lambda n: (n * 5, n * 5, n * 5))}


def join(film, tmp_path, clips):
    out = str(tmp_path / "film.mp4")
    seconds = film.join(clips, *SIZE, out)
    assert os.listdir(tmp_path) == ["film.mp4"], "nothing half finished is left"
    pictures, sound = made.watch(out)
    assert len(pictures) == round(seconds * 24)
    return seconds, pictures, sound


def near(picture, color, by=14):
    return np.abs(picture.reshape(-1, 3).mean(0) - color).max() < by


def pitch(sound):
    mono = sound.mean(0)
    return np.fft.rfft(mono * np.hanning(len(mono))).__abs__().argmax() * made.RATE / len(mono)


def test_a_hard_cut(film, tmp_path, shots):
    seconds, pictures, sound = join(film, tmp_path, [(shots["red"], 1), (shots["blue"], 1.5)])
    assert seconds == 2.5
    assert near(pictures[23], RED) and near(pictures[24], BLUE)
    assert abs(sound.shape[1] / made.RATE - 2.5) < .05
    assert abs(pitch(sound[:, 5000:40000]) - 440) < 10 and abs(pitch(sound[:, 60000:110000]) - 880) < 10


def test_a_clip_that_is_too_short_holds_its_last_picture(film, tmp_path, shots):
    seconds, pictures, _ = join(film, tmp_path, [(shots["mute"], 1.5), (shots["blue"], 1)])
    assert seconds == 2.5 and near(pictures[35], RED) and near(pictures[36], BLUE)


def test_a_clip_without_sound_is_silent(film, tmp_path, shots):
    _, _, sound = join(film, tmp_path, [(shots["mute"], 1)])
    assert np.abs(sound).max() < .01


def test_dissolve_shows_both_and_shortens_the_film(film, tmp_path, shots):
    seconds, pictures, _ = join(film, tmp_path, [film.Clip(shots["red"], 2, effect="dissolve", length=1), film.Clip(shots["blue"], 2)])
    assert seconds == 3
    assert near(pictures[20], RED) and near(pictures[36], (115, 30, 115), 20) and near(pictures[50], BLUE)


def test_wipe_goes_from_left_to_right(film, tmp_path, shots):
    seconds, pictures, _ = join(film, tmp_path, [film.Clip(shots["red"], 2, effect="wipe", length=1), film.Clip(shots["blue"], 2)])
    middle = pictures[36]
    assert seconds == 3 and near(middle[:, :30], BLUE, 25) and near(middle[:, 66:], RED, 25)


@pytest.mark.parametrize("effect, color", [("black", (0, 0, 0)), ("white", (255, 255, 255))])
def test_fading_through_a_colour_keeps_the_length(film, tmp_path, shots, effect, color):
    seconds, pictures, _ = join(film, tmp_path, [film.Clip(shots["red"], 2, effect=effect, length=1), film.Clip(shots["blue"], 2)])
    assert seconds == 4 and near(pictures[30], RED) and near(pictures[48], color, 25) and near(pictures[66], BLUE)


def test_an_effect_takes_at_most_half_of_a_clip_and_none_after_the_last(film):
    a, b, c = film.plan([film.Clip("a", 1, effect="dissolve", length=9), film.Clip("b", 4, effect="sparkle", length=1), film.Clip("c", 2, effect="black", length=1)])
    assert (a.over, b.effect, c.effect) == (.5, None, None)
    assert [(x.start, x.end) for x in (a, b, c)] == [(0, 1), (.5, 4.5), (4.5, 6.5)]


@pytest.mark.parametrize("speed, seconds", [(2, 1), (.5, 4), (100, .5)])  # never faster than 4 times
def test_speed_changes_the_length_but_not_the_pitch(film, tmp_path, shots, speed, seconds):
    long, pictures, sound = join(film, tmp_path, [film.Clip(shots["red"], 2, [speed, speed])])
    assert abs(long - seconds) < .05 and near(pictures[-1], RED)
    assert abs(pitch(sound[:, 3000:-3000]) - 440) < 12


def test_speed_that_changes_shows_the_right_moments(film, tmp_path, shots):
    clip = film.Clip(shots["steps"], 2, [1, 1, 1, 3, 3])
    _, pictures, _ = join(film, tmp_path, [clip])
    light = pictures.reshape(len(pictures), -1).mean(1) / 5
    for n in (0, 10, len(pictures) - 3):
        assert abs(light[n] - float(clip.source(n / 24)) * 24) < 2.5
    assert (np.diff(light) > -1).all(), "it never runs backwards"


def test_a_file_without_pictures_is_named_and_nothing_is_left(film, tmp_path, shots):
    bad = tmp_path / "in" / "sound-only.mp4"
    bad.parent.mkdir()
    import av
    with av.open(shots["red"]) as src, av.open(str(bad), "w") as out:
        stream = out.add_stream_from_template(src.streams.audio[0])
        for p in src.demux(src.streams.audio[0]):
            if p.dts is not None:
                p.stream = stream
                out.mux(p)
    with pytest.raises((ValueError, IndexError, av.error.FFmpegError)):
        film.join([(str(bad), 1)], *SIZE, str(tmp_path / "film.mp4"))
    assert os.listdir(tmp_path) == ["in"]
