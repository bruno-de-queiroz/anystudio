"""The shell of the app (app/index.html) in a real browser, on the ComfyUI stand-in."""
import json
import os
import shutil

import comfy
import made


def stored(pack, id, file="project.json"):
    def read():
        with open(pack.store.path(id, file), encoding="utf8") as f:
            return json.load(f)
    return comfy.on_server(read)


def film():
    return made.film([made.frame(1, action="She waits"), made.frame(2)], name="Test film")


def saved(page, pack, id):
    """Waits until the change is in the film's file."""
    for _ in range(100):
        if stored(pack, id)["v"] == 2:
            return
        page.wait_for_timeout(50)
    raise AssertionError("The film was not saved")


def pick(page, what, option):
    page.click(f"[data-a={what}]")
    page.get_by_role("option", name=option).click()


def test_opens_an_old_film_and_saves_format_2_with_a_backup(studio, pack):
    page, id = studio.open(film())
    assert stored(pack, id)["v"] == 1
    assert page.locator("[data-total]").inner_text().startswith("1 scenes, 2 frames")
    pick(page, "quality", "Final")
    saved(page, pack, id)
    assert (stored(pack, id)["v"], stored(pack, id)["film"]["q"]) == (2, "Final")
    assert stored(pack, id, "project-v1.json")["v"] == 1


def test_undo_and_redo(studio, pack):
    page, id = studio.open(film())
    quality = page.locator("[data-a=quality]")
    pick(page, "quality", "Final")
    page.click("[data-a=undo]")
    assert "Draft" in quality.inner_text()
    page.click("[data-a=redo]")
    assert "Final" in quality.inner_text()
    page.locator("body").press("Control+z")
    assert "Draft" in quality.inner_text()
    page.locator("body").press("Control+Shift+z")
    assert "Final" in quality.inner_text()


def test_what_another_window_wrote_is_kept(studio, pack):
    page, id = studio.open(film())
    theirs = stored(pack, id) | {"name": "Theirs"}
    comfy.on_server(lambda: pack.store.save(id, theirs))
    pick(page, "quality", "Final")
    page.click("[data-dialog=confirm] [data-answer=no]")
    assert stored(pack, id)["name"] == "Theirs" and stored(pack, id)["film"]["q"] == "Draft"
    page.click("[data-a=reload]")
    page.wait_for_function("() => document.querySelector('[data-a=films]').textContent === 'Theirs'")
    again = stored(pack, id) | {"name": "Again"}
    comfy.on_server(lambda: pack.store.save(id, again))
    pick(page, "quality", "Final")
    page.click("[data-dialog=confirm] [data-answer=yes]")
    page.wait_for_selector("[data-dialog=confirm]", state="detached")
    assert stored(pack, id)["name"] == "Theirs" and stored(pack, id)["film"]["q"] == "Final"


def test_lists_makes_and_deletes_films(studio, pack):
    page, id = studio.open(film())
    page.click("[data-a=films]")
    page.fill("[data-new-film]", "A second film")
    pick(page, "fmt", "9:16")
    page.click("[data-a=createFilm]")
    page.wait_for_function("() => document.querySelector('[data-a=films]').textContent === 'A second film'")
    new = page.evaluate("new URLSearchParams(location.search).get('film')")
    try:
        assert stored(pack, new)["film"]["format"] == "9:16"
        page.click("[data-a=films]")
        page.click(f"[data-a=delFilm][data-id='{id}']")
        page.click("[data-dialog=confirm] [data-answer=yes]")
        page.wait_for_selector(f"[data-a=delFilm][data-id='{id}']", state="detached")
        assert not os.path.exists(os.path.join(pack.store.root, id))
    finally:
        shutil.rmtree(os.path.join(pack.store.root, new), ignore_errors=True)


def test_an_unknown_route_goes_to_the_film(studio):
    page, _ = studio.open(film(), hash="#/frame/2")
    title = page.locator("[data-title]")
    assert title.inner_text() == "Frame 2"
    for bad in ["#/frame/99", "#/no/such/page"]:
        page.evaluate("h => location.hash = h", bad)
        page.wait_for_function("() => location.hash === '#/' && document.querySelector('[data-title]').textContent === 'Whole film'")
