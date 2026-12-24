"""Saving films. A mistake here could cost somebody their work."""
import json
import os

import pytest

import made


@pytest.fixture
def store(pack, tmp_path):
    return pack.Store(str(tmp_path))


def put(store, id, file, data=b"x"):
    full = store.path(id, file)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "wb") as f:
        f.write(data)


def test_a_film_comes_back_as_it_was_saved(store):
    id = store.create("  Där är ljuset!  ", made.film([made.frame(1, script="“Hej”")]))
    data = store.load(id)
    assert id == "d-r-r-ljuset" and data["name"] == "Där är ljuset!" and data["frames"][0]["script"] == "“Hej”"


def test_films_with_the_same_name_get_their_own_folder(store):
    assert [store.create("One") for _ in range(3)] == ["one", "one-2", "one-3"]


def test_a_film_needs_a_name(pack, store):
    with pytest.raises(pack.Refused):
        store.create("   ")


def test_saving_keeps_the_version_before(store, tmp_path):
    id = store.create("One", made.film())
    data = store.load(id)
    data["frames"] = [made.frame(1)]
    assert store.save(id, data) == 2
    assert json.loads((tmp_path / id / "project.json.bak").read_text("utf8"))["frames"] == []
    assert not list((tmp_path / id).glob("*.tmp"))


def test_an_older_window_cannot_overwrite_a_newer_one(pack, store):
    id = store.create("One", made.film())
    first, second = store.load(id), store.load(id)
    first["name"] = "First"
    store.save(id, first)
    with pytest.raises(pack.Refused) as e:
        store.save(id, second)
    assert e.value.status == 409 and store.load(id)["name"] == "First"


@pytest.mark.parametrize("data", [None, [], {}, {"frames": "none"}])
def test_something_that_is_no_film_is_not_saved(pack, store, data):
    id = store.create("One", made.film())
    with pytest.raises(pack.Refused):
        store.save(id, data)
    assert store.load(id)["name"] == "One"


def test_a_failed_save_leaves_the_film_alone(store, tmp_path):
    id = store.create("One", made.film())
    data = {**store.load(id), "bad": {1, 2}}  # a set can't be written as JSON
    with pytest.raises(TypeError):
        store.save(id, data)
    assert store.load(id)["rev"] == 1 and not list((tmp_path / id).glob("*.tmp"))


@pytest.mark.parametrize("file", ["../other/project.json", "../../x", "frames/../../x", ".", "", pytest.param("C:/Windows/win.ini", marks=pytest.mark.skipif(os.name != "nt", reason="an ordinary name on other systems")), "/etc/passwd"])
def test_files_outside_the_film_are_refused(pack, store, file):
    id = store.create("One")
    store.create("Other")
    with pytest.raises((pack.Refused, ValueError)):
        store.path(id, file)


@pytest.mark.parametrize("id", ["..", "../one", "One", "one/", "", "nothing-here"])
def test_only_real_films_can_be_opened(pack, store, id):
    store.create("One")
    with pytest.raises(pack.Refused):
        store.load(id)


def test_the_list_shows_the_newest_first_and_survives_a_damaged_film(store, tmp_path):
    old, new, bad = (store.create(n) for n in ("Old", "New", "Bad"))
    (tmp_path / bad / "project.json").write_text("{", "utf8")
    (tmp_path / "Not a film").mkdir()
    for at, id in enumerate((old, new, bad)):
        os.utime(tmp_path / id / "project.json", (at + 1, at + 1))
    assert [(p["id"], p["name"]) for p in store.projects()] == [("bad", "bad"), ("new", "New"), ("old", "Old")]


def test_no_films_yet(pack, tmp_path):
    assert pack.Store(str(tmp_path / "missing")).projects() == []


def test_a_new_file_never_replaces_an_old_one(store):
    id = store.create("One")
    seen = []
    for _ in range(3):
        full, name = store.target(id, "characters/Mara Lind", "My Face.PNG", {".png"})
        put(store, id, name)
        seen.append(name)
    assert seen == [f"characters/mara-lind/my-face{n}.png" for n in ("", "-2", "-3")]


@pytest.mark.parametrize("folder, name", [("secrets", "a.png"), ("", "a.png"), ("characters/a/b", "a.png"), ("frames", "a.exe"), ("frames", "a")])
def test_unknown_folders_and_kinds_of_files_are_refused(pack, store, folder, name):
    id = store.create("One")
    with pytest.raises(pack.Refused):
        store.target(id, folder, name, {".png"})


def test_moving_an_asset(pack, store):
    id = store.create("One")
    put(store, id, "props/lamp/lamp.png", b"lamp")
    assert store.move(id, "props/lamp/lamp.png", "props/lamp") == "props/lamp/lamp.png"
    assert store.move(id, "props/lamp/lamp.png", "other/old") == "other/old/lamp.png"
    assert open(store.path(id, "other/old/lamp.png"), "rb").read() == b"lamp" and not os.path.exists(store.path(id, "props/lamp/lamp.png"))
    for gone in ("props/lamp/lamp.png", "project.json"):
        with pytest.raises(pack.Refused):
            store.move(id, gone, "other/old")


def test_making_a_folder(pack, store):
    id = store.create("One")
    store.make_folder(id, "props/Old Lamp")
    assert os.path.isdir(store.path(id, "props/old-lamp"))
    with pytest.raises(pack.Refused):
        store.make_folder(id, "props")


def test_deleting_clips_touches_nothing_else(store):
    id = store.create("One")
    assert store.clips(id) == []
    for file in ("clips/clip-1.mp4", "clips/clip-2.mp4", "clips/notes.txt", "frames/frame-1.png"):
        put(store, id, file)
    store.delete_clips(id, ["clips/clip-1.mp4", "clips/notes.txt", "frames/frame-1.png", "project.json", "clips/../project.json", "../one/project.json"])
    assert [c["file"] for c in store.clips(id)] == ["clips/clip-2.mp4"]
    assert all(os.path.isfile(store.path(id, f)) for f in ("clips/notes.txt", "frames/frame-1.png", "project.json"))


def test_deleting_files_of_an_asset(pack, store):
    id = store.create("One")
    for file in ("characters/mara/sheet.png", "characters/mara/old.png", "props/lamp.png", "clips/clip-1.mp4", "clips/still.png"):
        put(store, id, file)
    for bad in ("project.json", "clips/clip-1.mp4", "clips/still.png", "../one/project.json"):
        with pytest.raises(pack.Refused):
            store.delete_files(id, ["props/lamp.png", bad])
    assert os.path.isfile(store.path(id, "props/lamp.png")), "one refused file stops all"
    store.delete_files(id, ["characters/mara/sheet.png", "props/lamp.png", "props/gone.png"])
    assert os.path.isfile(store.path(id, "characters/mara/old.png"))
    store.delete_files(id, ["characters/mara/old.png"])
    assert not os.path.exists(store.path(id, "characters/mara")) and os.path.isdir(store.path(id, "characters"))


def test_a_new_file_never_gets_the_name_of_a_deleted_one(store):
    id = store.create("One")
    for file in ("props/lamp.png", "props/lamp-2.png"):
        put(store, id, file)
    store.delete_files(id, ["props/lamp-2.png"])
    assert store.target(id, "props", "lamp.png", {".png"})[1] == "props/lamp-3.png"


@pytest.fixture
def finished(tmp_path_factory):
    return tmp_path_factory.mktemp("finished")


def two(data):
    """The same film as the new interface saves it: format 2."""
    states = [{"id": "s2", "n": "Default", "views": [{"id": "v3", "n": "", "i": "characters/mara/mara.png"}]}]
    return {"v": 2, "name": data["name"], "rev": data["rev"], "film": {"links": []}, "scenes": [{"id": 1, "links": []}],
            "frames": [], "assets": [{"id": "a1", "t": "Character", "n": "Mara", "states": states}], "nextId": 4}


def test_the_first_save_in_format_2_keeps_the_old_film(store, tmp_path):
    id = store.create("One", made.film([made.frame(1)]))
    old = store.load(id)
    store.save(id, two(old))
    kept = tmp_path / id / "project-v1.json"
    assert json.loads(kept.read_text("utf8")) == old
    store.save(id, store.load(id))
    store.save(id, store.load(id))
    assert json.loads(kept.read_text("utf8")) == old, "only the first save keeps it"


def test_a_save_in_the_old_format_or_of_a_new_film_keeps_no_copy(store, tmp_path):
    one = store.create("One", made.film())
    store.save(one, store.load(one))
    started = store.create("Two", two({"name": "Two", "rev": 0}))
    store.save(started, store.load(started))
    assert not list(tmp_path.glob("*/project-v1.json"))


@pytest.mark.parametrize("format", [1, 2])
def test_the_files_of_a_film_of_either_format(store, finished, format):
    id = store.create("One", made.film())
    if format == 2:
        store.save(id, two(store.load(id)))
    for file in ("characters/mara/mara.png", "clips/clip-1.mp4"):
        put(store, id, file)
    assert [p["name"] for p in store.projects()] == ["One"]
    count = store.contents(id, str(finished))
    assert (count["assets"], count["clips"]) == (1, 1), "the kept old film is no asset"
    assert store.move(id, "characters/mara/mara.png", "other/old") == "other/old/mara.png"
    store.delete_files(id, ["other/old/mara.png"])
    store.delete_clips(id, ["clips/clip-1.mp4"])
    assert store.clips(id) == []
    store.remove(id, str(finished))
    assert store.projects() == []


def test_deleting_a_film_takes_everything_of_it_and_nothing_else(store, finished, tmp_path):
    one, two = store.create("One"), store.create("One two")
    for id in (one, two):
        for file in ("characters/mara/mara.png", "sounds/a.wav", "frames/f.png", "clips/c.mp4", "camera/blocks.png", "grids/g.png"):
            put(store, id, file, b"12345")
        (finished / id).mkdir()
        (finished / id / f"{id}-20260101-101010.mp4").write_bytes(b"12345")
        (finished / id / "20260101-101010-clip_00001_.mp4").write_bytes(b"12345")
    size = os.path.getsize(store.path(one, "project.json"))
    assert store.contents(one, str(finished)) == {"assets": 3, "clips": 1, "films": 1, "size": size + 8 * 5}
    store.remove(one, str(finished))
    assert os.listdir(tmp_path) == [two] and os.listdir(finished) == [two]
    assert store.contents(two, str(finished))["assets"] == 3


def test_a_film_without_finished_films_can_be_deleted(store, finished, tmp_path):
    store.remove(store.create("One"), str(finished))
    assert os.listdir(tmp_path) == [] and os.listdir(finished) == []


@pytest.mark.parametrize("id", ["", ".", "..", "../one", "not-there", "One"])
def test_only_a_film_can_be_deleted(pack, store, finished, tmp_path, id):
    store.create("One")
    (tmp_path / "not-there").mkdir()
    with pytest.raises(pack.Refused):
        store.remove(id, str(finished))
    assert sorted(os.listdir(tmp_path)) == ["not-there", "one"]


def test_a_film_in_use_is_left_whole(pack, store, finished, tmp_path, monkeypatch):
    id = store.create("One")
    (finished / id).mkdir()
    real = os.rename

    def busy(a, b):
        if a == os.path.join(str(finished), id):
            raise PermissionError("in use")
        real(a, b)
    monkeypatch.setattr(os, "rename", busy)
    with pytest.raises(pack.Refused, match="nothing was deleted"):
        store.remove(id, str(finished))
    assert store.load(id)["name"] == "One" and os.listdir(tmp_path) == [id] and os.listdir(finished) == [id]


def test_a_linked_folder_is_not_followed(pack, store, finished, tmp_path):
    id = store.create("One")
    other = tmp_path / "my pictures"
    other.mkdir()
    (other / "holiday.png").write_bytes(b"x")
    try:
        os.symlink(other, finished / id, target_is_directory=True)
    except OSError:
        pytest.skip("Windows allows links only in developer mode")
    with pytest.raises(pack.Refused, match="link"):
        store.remove(id, str(finished))
    assert (other / "holiday.png").exists() and store.load(id)
