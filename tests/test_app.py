"""The whole app in a real browser: real clicks, real saving, and a stand-in for ComfyUI that makes flat pictures and clips."""
import sys
import json
import os
import re

import numpy as np
import pytest

import made
from comfy import INPUT, OUTPUT
from test_logic import FILES, RISING, three

TOP_VIEW = {"i": "maps/top.png", "x": .5, "y": 1.25, "w": 9, "a": 1, "r": 0}


def saved(page):
    """Wait until everything is on disk, then read it."""
    page.wait_for_function("!saving && JSON.stringify(state()) == saved")
    with open(os.path.join(INPUT, "storyboard", page.evaluate("PID"), "project.json"), encoding="utf8") as f:
        return json.load(f)


def card(page, id):
    return page.locator(f'#scenes [data-pk=frame][data-id="{id}"]').first


def toast(page, text):
    page.locator("#note", has_text=text).wait_for()


def undo(page):
    page.click("#note [data-a=undel]")


# ---------- films

def test_the_first_film_from_an_empty_start_to_disk_and_back(studio, pack, monkeypatch, tmp_path):
    monkeypatch.setattr(pack, "store", pack.Store(str(tmp_path)))
    page = studio.page("/anystudio/app/index.html")
    page.get_by_text("No films yet.").wait_for()
    page.fill("#nfn", "The Last Light")
    page.click("#nf button.go")
    page.wait_for_function("PID == 'the-last-light' && !dlg.open")
    page.locator("#scenes [data-a=add]").first.click()
    page.fill("[data-dir=script]", "MARA kneels.")
    page.focus("[data-dir=action]")
    page.keyboard.press("Tab")
    page.keyboard.type("4.5")
    page.wait_for_function("rev > 1 && JSON.stringify(state()) == saved")
    page.reload()
    page.wait_for_function("frames.length == 1")
    assert page.evaluate("[NAME, fi(1).script, +fi(1).dur]") == ["The Last Light", "MARA kneels.", 4.5]


def test_a_film_without_a_name_is_explained(studio):
    page, _ = studio.open(three(), FILES)
    page.click("#fname")
    page.click("#nf button.go")
    page.locator("#nfe", has_text="Give the film a name").wait_for()


def test_two_windows_cannot_overwrite_each_other(studio):
    first, id = studio.open(three(), FILES)
    second = studio.page(f"/anystudio/app/index.html?film={id}")
    second.wait_for_function("id => PID == id", arg=id)
    card(first, 1).click()
    first.fill("[data-dir=script]", "From the first window")
    saved(first)
    card(second, 1).click()
    second.fill("[data-dir=script]", "From the second window")
    second.get_by_text("Changed in another window").wait_for()
    second.click("[data-a=reload]")
    second.wait_for_function("fi(1).script == 'From the first window'")


def test_deleting_another_film(studio, new_film):
    page, id = studio.open(three(), FILES)
    other = new_film(three(), {**FILES, "clips/a.mp4": b"x"}, "Old <b>film</b>")
    page.click("#fname")
    page.click(f'[data-a=delFilm][data-id="{other}"]')
    page.locator("#dlg h2", has_text="Delete Old <b>film</b>?").wait_for()
    assert "its storyboard, 6 pictures and sounds and 1 clip" in page.locator("#dlg").inner_text()
    page.click("#dlg [data-a=films]")
    assert os.path.isdir(os.path.join(INPUT, "storyboard", other)), "Cancel keeps it"
    page.click(f'[data-a=delFilm][data-id="{other}"]')
    page.click("[data-a=delFilm2]")
    page.locator(f'[data-a=openFilm][data-id="{id}"]').wait_for()  # the list is back
    assert page.locator(f'[data-a=openFilm][data-id="{other}"]').count() == 0
    assert not os.path.exists(os.path.join(INPUT, "storyboard", other)) and saved(page)["frames"]
    assert page.evaluate("PID") == id


def test_deleting_the_open_film_does_not_bring_it_back(studio, new_film):
    page, id = studio.open(three(), FILES)
    other = new_film(three(), FILES, "Another")
    card(page, 1).click()
    page.fill("[data-dir=script]", "A last change that is not saved yet")
    page.evaluate("films()")
    page.click(f'[data-a=delFilm][data-id="{id}"]')
    page.click("[data-a=delFilm2]")
    page.wait_for_function("id => PID && PID != id", arg=id)
    page.wait_for_timeout(700)
    assert not os.path.exists(os.path.join(INPUT, "storyboard", id)) and os.path.isdir(os.path.join(INPUT, "storyboard", other))


def test_a_film_that_is_being_made_cannot_be_deleted(studio, comfy):
    comfy.hold = True
    page, id = studio.open(three(), FILES)
    page.click("#runb")
    page.wait_for_function("jobs.length == 2 && jobs.every(j => j.id)")
    page.click("#fname")
    page.click(f'[data-a=delFilm][data-id="{id}"]')
    page.locator("#nfe", has_text="still being made").wait_for()
    assert os.path.isdir(os.path.join(INPUT, "storyboard", id))


# ---------- scenes and frames

def test_frames_can_be_added_and_a_deleted_one_comes_back(studio):
    page, _ = studio.open(three(), FILES)
    card(page, 1).click()
    page.click("#insp [data-a=del]")
    toast(page, "Frame 1 deleted")
    assert page.evaluate("[frames.map(f => f.id), Object.keys(trans)]") == [[2, 3], []]
    undo(page)
    assert page.evaluate("[frames.map(f => f.id), trans[1].text]") == [[1, 2, 3], "Whip pan"]


def test_deleting_a_scene_takes_its_clips_but_no_pictures(studio):
    clips = {f"clips/{n}.mp4": b"x" for n in ("clip-1", "preview-2", "clip-3", "clip-12")}
    page, id = studio.open(three(), {**FILES, **clips})
    page.locator('#scenes [data-pk=scene][data-id="1"]').first.click()
    page.click("#insp [data-a=delS]")
    page.locator("#dlg", has_text="2 frames and 2 clips").wait_for()
    page.click("[data-a=delS2]")
    toast(page, "Scene 1 deleted")
    home = os.path.join(INPUT, "storyboard", id)
    assert sorted(os.listdir(os.path.join(home, "clips"))) == ["clip-12.mp4", "clip-3.mp4"]
    assert os.path.isfile(os.path.join(home, "frames", "a.png")) and os.path.isfile(os.path.join(home, "characters", "mara", "mara.png"))
    data = saved(page)
    assert [f["id"] for f in data["frames"]] == [3] and len(data["scenes"]) == 1 and data["trans"] == {}


def test_transitions_between_frames_and_scenes(studio):
    page, _ = studio.open(three(), FILES)
    page.locator('#scenes [data-a=trans][data-id="1"]').first.click()
    page.click("#dlg [data-a=cut]")
    assert page.evaluate("clips().length") == 3
    page.locator('#scenes [data-a=trans][data-id="1"]').first.click()
    page.click("#dlg [data-pre='Ink bleed']")
    page.click("#dlg [data-a=settrans]")
    page.locator('#scenes [data-a=trans][data-id="2"]').first.click()
    page.click("#fxk [data-k=wipe]")
    page.click("#dlg [data-a=setout]")
    data = saved(page)
    assert data["trans"]["1"]["text"] == "Ink bleed" and data["scenes"][0]["out"]["k"] == "wipe"


# ---------- floor plan

@pytest.mark.parametrize("width", [1400, 560])
def test_a_click_on_a_camera_opens_its_frame(studio, width):
    """The camera used to slip away from under the mouse, so the click was lost."""
    data = three()
    for n, f in enumerate(data["frames"][:2]):
        f["cam"]["yaw"] = n * 90
    page, _ = studio.open(data, FILES, width=width)
    page.locator('#scenes [data-pk=scene][data-id="1"]').first.click()
    camera = page.locator('.plb .map button[data-id="2"]')
    camera.scroll_into_view_if_needed()
    box = camera.bounding_box()
    x, y = box["x"] + box["width"] * .25, box["y"] + box["height"] * .25
    page.mouse.move(x, y)
    page.mouse.down()
    page.wait_for_timeout(150)  # as long as a person holds the button
    page.mouse.up()
    page.wait_for_function("open && pk.lv == 'frame' && pk.id == 2")


def test_placing_an_own_floor_plan(studio, tmp_path):
    page, _ = studio.open(three(), FILES)
    (tmp_path / "Top view.png").write_bytes(made.png(size=(200, 100)))
    page.locator('#scenes [data-pk=scene][data-id="1"]').first.click()
    page.click("#insp [data-a=plPick]")
    page.set_input_files("#plup", str(tmp_path / "Top view.png"))
    page.locator("[data-pl=move]").wait_for()
    plan = lambda: page.evaluate("planOf(scenes[0])")
    start = plan()
    assert start["i"] == "maps/top-view.png" and start["a"] == .5
    page.locator("[data-pl=move]").scroll_into_view_if_needed()
    box = page.locator("[data-pl=move]").bounding_box()
    page.mouse.move(box["x"] + 20, box["y"] + 20)
    page.mouse.down()
    page.mouse.move(box["x"] + 60, box["y"] + 40, steps=4)
    page.mouse.up()
    moved = plan()
    assert moved["x"] > start["x"] and moved["y"] > start["y"] and moved["w"] == start["w"]
    page.click("[data-a=plTurn]")
    page.fill("[data-pln=w]", "6")
    page.focus("[data-pl=move]")
    page.keyboard.press("ArrowLeft")
    after = plan()
    assert (after["r"], after["w"]) == (90, 6) and after["x"] == pytest.approx(moved["x"] - .1)
    page.click("[data-a=plOk]")
    assert saved(page)["scenes"][0]["plan"]["r"] == 90


def test_cancel_and_undo_bring_the_floor_plan_back(studio):
    page, _ = studio.open(made.film(three()["frames"], [made.scene(1, plan=TOP_VIEW), made.scene(2)]), {**FILES, "maps/top.png": made.png()})
    page.locator('#scenes [data-pk=scene][data-id="1"]').first.click()
    page.click("[data-a=plEdit]")
    page.click("[data-a=plTurn]")
    page.click("[data-a=plNo]")
    assert page.evaluate("scenes[0].plan") == TOP_VIEW
    page.click("[data-a=plOut]")
    assert page.evaluate("scenes[0].plan") is None
    undo(page)
    assert page.evaluate("scenes[0].plan") == TOP_VIEW


# ---------- the curves

def test_points_on_the_pacing_curve(studio):
    page, _ = studio.open(three(), FILES)
    page.locator('#scenes [data-pk=scene][data-id="1"]').first.click()
    points = lambda: page.evaluate("(scenes[0].pace || []).length")
    page.wait_for_function("performance.now() > 500")
    box = page.locator(".flg svg").bounding_box()
    x, y = box["x"] + box["width"] * .3, box["y"] + box["height"] / 2
    page.mouse.click(x, y)
    assert points() == 3
    page.wait_for_timeout(500)  # sooner would be the second half of a double click
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x, y - 30, steps=5)
    page.mouse.up()
    lengths = page.evaluate("[+fi(1).dur, +fi(2).dur]")
    assert lengths[0] < lengths[1] and sum(lengths) == pytest.approx(6), "high is short, and the scene stays as long"
    page.wait_for_timeout(500)
    page.mouse.click(x, y - 30)
    assert points() in (0, 2) and page.evaluate("[+fi(1).dur, +fi(2).dur]") == [3, 3]


def test_the_whole_film_in_one_row_and_its_speed(studio):
    page, _ = studio.open(three(), FILES)
    page.locator("#scenes [data-pk=film]").first.click()
    assert page.locator(".flg").count() == 2
    page.click("[data-a=flK][data-k=speed]")
    page.wait_for_function("performance.now() > 500")
    page.locator('.flg[data-id="2"] svg').click(position={"x": 60, "y": 50})
    assert page.evaluate("scenes[1].speed.length") == 3
    undo(page)
    assert page.evaluate("scenes[1].speed") is None


# ---------- the camera, drawings and assets

def drag(page, target, by, start=(.5, .5)):
    target.scroll_into_view_if_needed()
    box = target.bounding_box()
    x, y = box["x"] + box["width"] * start[0], box["y"] + box["height"] * start[1]
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + by[0], y + by[1], steps=6)
    page.mouse.up()


def test_a_frame_without_a_background_has_the_same_camera(studio, comfy):
    page, _ = studio.open(three(), FILES)
    card(page, 1).click()
    page.click("#insp [data-a=utab][data-t=cam]")
    page.wait_for_function("fi(1).stage && !fi(1).stage.n")
    assert page.locator(".cp, [data-bare], [data-a=matchPic]").count() == 0, "one mode, no small map"
    assert not page.evaluate("fi(1).stage.mine || blockedSet(fi(1))"), "opening it changes nothing in the picture"
    drag(page, page.locator(".cv canvas"), (-60, 20), (.1, .15))
    page.click("[data-a=lookSet]")
    turned = page.evaluate("fi(1).cam")
    assert turned["yaw"] == 18 and turned["pitch"] == 14 and saved(page)["frames"][0]["cam"] == turned
    page.click("[data-a=whoOpen]")
    page.click('[data-a=stagePick][data-k="Mara"]')
    page.fill("#posein", "crouch")
    page.press("#posein", "Enter")
    f = page.evaluate("fi(1)")
    assert f["stage"]["who"]["Mara"]["ps"] == "crouch" and f["figs"][0]["n"] == "Mara" and max(p[1] for p in f["figs"][0]["j"]) < 1.2
    page.evaluate("fi(1).ask = 'Mara hides.'; A.gen(); null")
    page.wait_for_function("fi(1).img == 'frames/frame-1.png'")
    assert "/camera/blocks-" in comfy.made("picture")[-1]["image1"]["inputs"]["image"], "the picture follows the pose"


def test_a_drawing_with_a_note_reaches_h3_as_words(studio):
    page, _ = studio.open(three(), FILES)
    card(page, 1).click()
    page.click("[data-a=drawOnF]")
    drag(page, page.locator("#pic"), (90, 0), (.3, .5))
    page.fill("#nt", "She turns her head")
    page.keyboard.press("Enter")
    page.click("[data-a=drawDone]")
    assert "She turns her head." in page.evaluate("prompt(clipOf(fi(1)))")
    page.click("[data-a=drawDel]")
    assert "turns her head" not in page.evaluate("prompt(clipOf(fi(1)))")
    undo(page)
    assert saved(page)["frames"][0]["dws"][0]["marks"][0]["note"] == "She turns her head"


def test_extracting_people_and_the_place_from_a_picture(studio, comfy):
    page, id = studio.open(made.film([made.frame(1, img="frames/a.png")]), FILES)
    card(page, 1).click()
    page.click("[data-a=extractN]")
    page.locator(".fnd").nth(2).wait_for()
    names = page.locator(".fnd input[data-nk=n]")
    assert [names.nth(i).input_value() for i in range(3)] == ["Mara", "Old room", "Lantern"]
    page.locator('.fnd input[data-nk=keep]').nth(2).uncheck()
    page.click("[data-a=useFound]")
    page.wait_for_function("assets.length == 2 && !fi(1).found")
    data = saved(page)
    assert data["frames"][0]["chars"] == ["Mara"] and data["scenes"][0]["d"]["art"]["set"] == "Old room"
    assert "Remove every person" in comfy.made("picture")[0]["picture"]["inputs"]["prompt"], "the place is kept without her"
    assert all(os.path.isfile(os.path.join(INPUT, "storyboard", id, a["i"])) for a in data["assets"])


def test_a_new_character_with_a_sheet(studio, comfy):
    page, _ = studio.open(three(), FILES)
    page.click("#tb [data-a=assets]")
    page.click("[data-a=newR]")
    page.fill("[data-ck=n]", "Mara")
    page.click("[data-a=sheetC]")
    page.locator("#cerr", has_text="already used").wait_for()
    page.fill("[data-ck=n]", "Ivo")
    page.fill("[data-ck=look]", "Old man, grey beard")
    page.click("[data-a=sheetC]")
    page.wait_for_function("C?.sheet")
    page.click("[data-a=saveC]")
    page.wait_for_function("assets.length == 3")
    assert page.evaluate("assets[2].i") == "characters/ivo/sheet.png" and "Old man, grey beard." in comfy.made("picture")[0]["picture"]["inputs"]["prompt"]


def add_reference(page):
    if not page.locator(".rpk").count():
        page.click("[data-a=refC]")


def test_a_reference_can_be_made_on_the_way(studio, comfy):
    page, _ = studio.open(*placed())
    page.evaluate("view('Mara')")
    page.click("[data-a=editA]")
    page.fill("[data-ck=wear]", "Red coat")
    page.click("[data-a=refC]")
    assert page.locator('.rpg [title="Lamp"]').count() == 1
    page.click("[data-a=refNew][data-t=Prop]")
    page.click("[data-a=backC]")
    assert page.input_value("[data-ck=wear]") == "Red coat" and page.locator("#dlg h2").inner_text() == "Edit Character sheet of Mara", "Back returns to the page it came from"
    page.click("[data-a=refC]")
    page.click("[data-a=refNew][data-t=Prop]")
    page.fill("[data-ck=n]", "Hat")
    page.fill("[data-ck=look]", "A straw hat")
    page.click("[data-a=sheetC]")
    page.wait_for_function("C?.sheet && !C.busy")
    page.click("[data-a=saveC]")
    page.wait_for_function("C?.edit == 'Mara' && C.pics.length == 2")
    assert page.evaluate("C.pics[1].i == ast('Hat').i") and page.input_value("[data-ck=wear]") == "Red coat"


def test_a_new_prop_from_words_goes_into_the_frame(studio, comfy):
    data = three()
    data["film"]["pm"] = "klein"
    page, id = studio.open(data, FILES)
    card(page, 1).click()
    page.click('[data-a=pick][data-k="aProp"]')
    page.click("[data-a=newF][data-c=Prop]")
    assert page.locator("[data-a=saveC]").is_hidden(), "nothing to save yet"
    page.fill("[data-ck=look]", "Old")
    page.click("[data-a=saveC]")
    page.fill("[data-ck=look]", "")
    page.locator("#cerr", has_text="Give the prop a name").wait_for()
    page.fill("[data-ck=n]", "Brass lantern")
    page.click("[data-a=saveC]")
    page.locator("#cerr", has_text="Make the prop first, or choose a picture").wait_for()
    page.click("[data-a=sheetC]")
    page.locator("#cerr", has_text="describe the prop").wait_for()
    page.fill("[data-ck=look]", "Four glass panes. Dented.")
    page.fill("[data-ck=how]", "always lit")
    page.select_option("[data-pm]", "klein")
    page.select_option("[data-mp]", "2")
    page.click("[data-a=sheetC]")
    page.wait_for_function("C?.sheet")
    page.click("[data-a=saveC]")
    page.wait_for_function("assets.length == 3 && !dlg.open")
    data = saved(page)
    how = data["assets"][2].pop("made")
    assert how["pm"] == "klein" and how["real"] and how["look"] == "Four glass panes. Dented." and how["mp"] == 2 and how["sheet"] == 1 and "one single object" in how["prompt"] and "First row, four views" in how["prompt"]
    assert data["assets"][2] == {"t": "Prop", "n": "Brass lantern", "i": "props/brass-lantern/brass-lantern.png", "look": "Four glass panes. Dented.", "how": "always lit"}
    assert data["frames"][0]["refs"] == ["Brass lantern"] and os.path.isfile(os.path.join(INPUT, "storyboard", id, data["assets"][2]["i"]))
    sent = comfy.made("picture")[0]
    assert sent["picture"]["inputs"]["model"] == "klein", "the chosen picture model makes it"
    sizes = [n["inputs"] for n in sent.values() if {"width", "height"} <= set(n["inputs"])]
    assert sizes and all(1.9e6 < i["width"] * i["height"] < 2.1e6 and i["width"] % 32 == i["height"] % 32 == 0 for i in sizes), "two megapixels"
    assert "one single object: Brass lantern. Four glass panes. Dented." in sent["picture"]["inputs"]["prompt"]


def test_a_new_background_is_the_same_place_without_people(studio, comfy):
    data = three()
    data["film"]["format"] = "9:16"
    page, _ = studio.open(data, FILES)
    page.click("#tb [data-a=assets]")
    page.click("[data-a=goL][data-c=Background]")
    page.click("[data-a=newR]")
    page.fill("[data-ck=n]", "Night room")
    page.fill("[data-ck=wear]", "Blue moonlight")
    add_reference(page)
    page.click('[data-a=picC][data-i="frames/a.png"]')
    page.click("[data-a=sheetC]")
    page.wait_for_function("C?.sheet")
    page.click("[data-a=saveC]")
    page.locator("#dlg .crumb", has_text="Night room").wait_for()
    sent = comfy.made("picture")[0]
    assert sent["picture"]["inputs"]["prompt"].startswith("Remove every person from <image1>") and "Change only this: Blue moonlight." in sent["picture"]["inputs"]["prompt"]
    assert (sent["picture"]["inputs"]["width"], sent["picture"]["inputs"]["height"]) == (768, 1344), "in the format of the film"
    assert saved(page)["assets"][-1]["t"] == "Background"


def test_a_picture_can_be_saved_as_a_background_as_it_is(studio, comfy, tmp_path):
    (tmp_path / "My street.png").write_bytes(made.png())
    page, _ = studio.open(three(), FILES)
    card(page, 3).click()
    page.click('[data-a=pick][data-k="aBackground"]')
    page.click("[data-a=newF][data-c=Background]")
    add_reference(page)
    page.set_input_files("[data-up=C]", str(tmp_path / "My street.png"))
    page.fill("[data-ck=n]", "Street")
    page.click("[data-a=saveC]")
    page.wait_for_function("assets.length == 3 && !dlg.open")
    data = saved(page)
    assert data["assets"][2]["i"] == "backgrounds/street/my-street.png" and data["scenes"][1]["d"]["art"]["set"] == "Street" and not comfy.jobs


def test_a_character_from_several_pictures(studio, comfy, tmp_path):
    for name in ("Face.png", "Coat.png"):
        (tmp_path / name).write_bytes(made.png())
    page, _ = studio.open(three(), FILES)
    page.click("#tb [data-a=assets]")
    page.click("[data-a=goL][data-c=Character]")
    page.click("[data-a=newR]")
    page.fill("[data-ck=n]", "Ivo")
    add_reference(page)
    page.set_input_files("[data-up=C]", [str(tmp_path / "Coat.png"), str(tmp_path / "Face.png")])
    assert page.locator("#isS").count() == 0, "only one picture can already be a sheet"
    page.fill('[data-cu="0"]', "the coat")
    page.click('[data-a=topC][data-n="1"]')
    assert page.input_value('[data-cu="1"]') == "the coat", "the note stays with its picture"
    add_reference(page)
    page.click('[data-a=picC][data-i="frames/a.png"]')
    page.click('[data-a=saveC]')
    page.locator("#cerr", has_text="Make the character sheet first").wait_for()
    page.click("[data-a=sheetC]")
    page.wait_for_function("C?.sheet")
    sent = comfy.made("picture")[0]
    names = [sent[f"image{n}"]["inputs"]["image"].split("/")[-1].split(" ")[0] for n in (1, 2, 3)]
    assert names == ["face.png", "coat.png", "a.png"]
    text = sent["picture"]["inputs"]["prompt"]
    assert "the person in <image1>" in text and "Take only this from <image2>: the coat." in text and "<image3> shows more of the same person." in text
    page.click("[data-a=saveC]")
    page.locator("#dlg .crumb", has_text="Ivo").wait_for()
    assert saved(page)["assets"][-1]["i"] == "characters/ivo/sheet.png"


def test_pictures_can_be_taken_out_and_there_is_a_limit(studio, comfy, tmp_path):
    many = []
    for n in range(7):
        (tmp_path / f"p{n}.png").write_bytes(made.png())
        many.append(str(tmp_path / f"p{n}.png"))
    page, _ = studio.open(three(), FILES)
    page.click("#tb [data-a=assets]")
    page.click("[data-a=goL][data-c=Background]")
    page.click("[data-a=newR]")
    page.fill("[data-ck=n]", "Room")
    add_reference(page)
    page.set_input_files("[data-up=C]", many)
    page.locator("#cerr", has_text="Up to 6 pictures").wait_for()
    assert page.locator("[data-cu]").count() == 6
    for _ in range(5):
        page.click('[data-a=outC][data-n="1"]')
    add_reference(page)
    page.click('[data-a=picC][data-i="frames/a.png"]')
    page.fill('[data-cu="1"]', "the lamp")
    page.click("[data-a=sheetC]")
    page.wait_for_function("C?.sheet")
    text = comfy.made("picture")[0]["picture"]["inputs"]["prompt"]
    assert text.startswith("Edit <image1>. Add this from <image2>") and "the lamp." in text and "Remove every person" in text
    add_reference(page)
    page.click('[data-a=picC][data-i="frames/a.png"]')
    assert page.locator("[data-cu]").count() == 1, "a second click takes it out"


def test_describe_how_a_reference_is_used(studio, comfy):
    page, _ = studio.open(three(), FILES)
    first, other = page.evaluate("[picSig(frames[0]), picSig(frames[1])]")
    card(page, 1).click()
    name = page.locator("[data-how]").first.get_attribute("data-how")
    page.locator("[data-how]").first.fill("wears a blue raincoat")
    data = saved(page)
    assert data["frames"][0]["how"] == {name: "wears a blue raincoat"}
    text = page.evaluate("picReq(fi(frames[0].id)).text")
    assert "except where this note says otherwise: wears a blue raincoat." in text and f"Above all, and before anything else in this text: {name}: wears a blue raincoat." in text
    assert page.evaluate("[picSig(frames[0]), picSig(frames[1])]") == [page.evaluate("picSig(frames[0])"), other] and page.evaluate("picSig(frames[0])") != first
    assert "wears a blue raincoat" in page.evaluate("clipReq([frames[0]]).prompt")
    page.locator("[data-how]").first.fill("")
    assert "how" not in saved(page)["frames"][0] and page.evaluate("picSig(frames[0])") == first, "without it everything is as before"


def test_a_description_for_every_frame(studio, comfy):
    page, _ = studio.open(three(), FILES)
    card(page, 1).click()
    name = page.locator("[data-how]").first.get_attribute("data-how")
    page.evaluate("k => view(k)", name)
    page.fill("[data-as=how]", "always wet hair")
    assert page.locator("[data-a=keepS]").inner_text() == "Save"
    page.click("[data-a=keepS]")
    page.locator("[data-a=undoS]").wait_for()
    page.evaluate("dlg.close()")
    assert next(a for a in saved(page)["assets"] if a["n"] == name)["how"] == "always wet hair"
    assert page.locator("[data-how]").first.get_attribute("placeholder") == "always wet hair"
    assert "always wet hair" in page.evaluate("picReq(frames[0]).text")
    page.locator("[data-how]").first.fill("dry hair")
    text = page.evaluate("picReq(frames[0]).text")
    assert "dry hair" in text and "always wet" not in text, "the frame's own description wins"


def test_a_clip_says_what_differs_between_its_frames(studio, comfy):
    page, _ = studio.open(three(), FILES)
    prompt = page.evaluate("""() => { const [a, b] = frames, k = refs('frame', a.id).find(x => x.t == 'Character').k
        if (!refs('frame', b.id).some(x => x.k == k)) b.chars.push(k)
        a.how = {[k]: 'dry coat'}; b.how = {[k]: 'soaked coat'}; const two = clipReq([a, b]).prompt
        b.how = a.how; return [two, clipReq([a, b]).prompt, k] }""")
    two, same, k = prompt
    assert "note says" not in two and two.index(f"{k}: dry coat.") < two.index(f"{k}: soaked coat.")
    assert same.count("dry coat") == 1 and "except where its definition says otherwise" in same


def test_a_floor_plan_becomes_rooms(studio, comfy, tmp_path):
    made.floor_plan(tmp_path / "plan.png")
    page, _ = studio.open(three(), FILES)
    page.click("#tb [data-a=assets]")
    page.click("[data-a=goL][data-c=Background]")
    page.click("[data-a=newR]")
    add_reference(page)
    page.set_input_files("[data-up=C]", str(tmp_path / "plan.png"))
    page.select_option('[data-cas="0"]', "plan")
    page.wait_for_function("C.room")
    at = page.evaluate("async () => { const P = await getPlan(C); return [[60, 300], [705, 200], [400, 637], [705, 345], [245, 315], [350, 350], [500, 150]].map(([x, y]) => P.lab[y * P.W + x]).concat(P.M) }")
    assert at[:7] == [1, 1, 2, 3, 0, 0, 0], "outer wall, inner wall, window, door, and no word, note or table"
    assert 90 < at[7] < 110, "the outer walls give the size"
    look = """async a => { const P = await getPlan(C), o = roomView(P, {x: 400, y: 350, a, mm: 20}, [], 320, 180); const i = (100 * 320 + 175) * 4; return o[i] }"""
    assert page.evaluate(look, 90) == 252 - 2, "down the page is the window"
    assert page.evaluate(look, 180) < 210, "to the left is a wall"
    # the camera starts in a room, and the width can be typed
    x, y = page.evaluate("[C.room.x, C.room.y]")
    assert 75 < x < 1025 and 75 < y < 625
    page.fill("[data-rm=m]", "20")
    page.locator("[data-rm=m]").blur()
    assert abs(page.evaluate("async () => (await getPlan(C)).M") - 50) < 2


def test_a_background_on_a_floor_plan(studio, comfy, tmp_path):
    made.floor_plan(tmp_path / "plan.png")
    page, id = studio.open(three(), FILES)
    page.click("#tb [data-a=assets]")
    page.click("[data-a=goL][data-c=Background]")
    page.click("[data-a=newR]")
    page.fill("[data-ck=n]", "Flat")
    add_reference(page)
    page.set_input_files("[data-up=C]", str(tmp_path / "plan.png"))
    add_reference(page)
    page.click('[data-a=picC][data-i="frames/a.png"]')
    page.select_option('[data-cas="0"]', "plan")
    page.wait_for_function("C.room")
    page.click("[data-a=saveC]")
    page.locator("#cerr", has_text="Make the background first").wait_for()

    def drag(x0, y0, x1, y1):
        page.locator("#rmp").scroll_into_view_if_needed()
        b = page.locator("#rmp").bounding_box()
        page.mouse.move(b["x"] + x0 / 1100 * b["width"], b["y"] + y0 / 700 * b["height"])
        page.mouse.down()
        page.mouse.move(b["x"] + x1 / 1100 * b["width"], b["y"] + y1 / 700 * b["height"], steps=5)
        page.mouse.up()

    drag(300, 500, 300, 200)
    room = page.evaluate("C.room")
    assert abs(room["x"] - 300) < 5 and abs(room["y"] - 500) < 5 and abs(room["a"] - 270) < 3
    page.locator("#rmp").press("ArrowRight")
    page.locator("#rmp").press("Shift+ArrowRight")
    assert page.evaluate("C.room.x") == room["x"] + 8 and page.evaluate("C.room.a") == (room["a"] + 5) % 360
    page.click("[data-a=roomTool][data-t=box]")
    drag(400, 100, 600, 200)
    page.fill('[data-rb="0"]', "dining table")
    page.fill('[data-rh="0"]', "0.75")
    drag(100, 560, 200, 610)
    page.click('[data-a=roomOut][data-n="1"]')
    page.click("[data-a=roomTool][data-t=rub]")
    drag(690, 80, 720, 200)
    assert page.evaluate("async () => { const P = await getPlan(C); return P.lab[150 * P.W + 705] }") == 0
    page.click("[data-a=roomBack]")
    assert page.evaluate("C.room.rub.length") == 0
    page.select_option('[data-cas="1"]', "look")
    page.fill("[data-ck=wear]", "Evening")
    page.click("[data-a=sheetC]")
    page.wait_for_function("C?.sheet")
    page.click("[data-a=saveC]")
    page.locator("#dlg .crumb", has_text="Flat").wait_for()
    sent = comfy.made("picture")[0]
    first, second = (sent[f"image{n}"]["inputs"]["image"] for n in (1, 2))
    assert "/camera/rooms-" in first and "/camera/paint-" in second, "the plan itself is not sent"
    text = sent["picture"]["inputs"]["prompt"]
    assert "dining table on the right" in text and "samples of the colours" in text and "Evening." in text
    asset = saved(page)["assets"][-1]
    assert asset["made"]["room"]["boxes"][0]["n"] == "dining table" and asset["made"]["prompt"] == text
    # everything is shown again, and can be used for the next one
    page.evaluate("view('Flat')")
    shown = page.locator("#dlg").inner_text()
    assert "Evening" in shown and "What the model received" not in shown, shown
    page.click("[data-a=editA]")
    page.wait_for_function("C?.room")
    assert not page.locator("[data-ck=n], [data-ck=look]").count() and page.input_value("[data-ck=wear]") == "Evening" and page.input_value('[data-rb="0"]') == "dining table"
    page.evaluate("C.room.boxes[0].n = 'desk'")
    assert saved(page)["assets"][-1]["made"]["room"]["boxes"][0]["n"] == "dining table", "the first one keeps its values"


def test_a_changed_asset_is_changed_in_the_whole_film(studio, comfy):
    data, files = placed()
    page, _ = studio.open(data, files)
    in_place(page)
    page.evaluate("""() => {const f = fi(1); f.img = 'frames/frame-1.png'; (f.made ??= {})[f.img] = picSig(f); for (const g of frames) film.renders[ownKey(g)] = 'clips/p.mp4'; for (const c of clips()) film.renders[heldKey(c)] = 'clips/a.mp4'; film.last = {key: 'x', file: 'film.mp4'}; draw()}""")
    assert page.evaluate("[isOld(fi(1)), !!rendered(clipOf(fi(1))), !!pvFile(fi(1))]") == [False, True, True]
    page.evaluate("view('Lamp')")
    page.click("[data-a=editA]")
    assert not page.locator("[data-ck=n], [data-ck=look]").count()
    page.fill("[data-ck=say]", "The lamp is on")
    page.click("[data-a=sheetC]")
    page.wait_for_function("C?.sheet && C.sheet != 'props/lamp.png' && !C.busy")
    page.click("[data-a=saveC]")
    page.wait_for_function("ast('Lamp').i != 'props/lamp.png'")
    assert "The picture also shows: The lamp is on." in comfy.made("picture")[-1]["picture"]["inputs"]["prompt"]
    lamp = next(a for a in saved(page)["assets"] if a["n"] == "Lamp")
    assert [v["i"] for v in lamp["vers"]] == ["props/lamp.png", lamp["i"]] and lamp["say"] == "The lamp is on"
    gone = "isOld(fi(1)) && !rendered(clipOf(fi(1))) && !pvFile(fi(1)) && !film.last"
    assert page.evaluate(gone)
    page.evaluate("A.undel()")
    assert page.evaluate("ast('Lamp').i == 'props/lamp.png' && !isOld(fi(1)) && !!rendered(clipOf(fi(1))) && !!pvFile(fi(1)) && !!film.last && !ast('Lamp').vers")
    # a version can be chosen again
    page.evaluate("setVersion('Lamp', {i: 'characters/mara/sheet.png', look: 'Other'}); view('Lamp')")
    page.click("[data-a=useV][data-n='0']")
    assert page.evaluate("ast('Lamp').i") == "props/lamp.png" and page.evaluate("ast('Lamp').vers.length") == 2


def test_another_view_of_a_prop_is_painted(studio, comfy):
    page, _ = studio.open(*placed())
    page.evaluate("view('Lamp')")
    for n, name in enumerate(("From the side", "From the back", "From above"), 1):
        page.click("[data-a=vNew]")
        assert page.input_value("[data-ck=vn]") == name, "the next side that is missing"
        page.click("[data-a=sheetC]")
        page.wait_for_function("C?.sheet && !C.busy")
        page.click("[data-a=saveC]")
        page.wait_for_function("n => ast('Lamp').vs?.length == n && !jobs.length", arg=n)
        assert page.evaluate("ast('Lamp').vs.at(-1).n") == name
        sent = comfy.made("picture")[-1]
        assert sent["image1"]["inputs"]["image"].endswith("props/lamp.png") and "very same object" in sent["picture"]["inputs"]["prompt"]
    assert not page.locator("[data-a=vNew]").count(), "four pictures are the most"
    # a character: any view in own words, painted from the sheet
    page.evaluate("assets.find(a => a.n == 'Mara').tall = 1.65; view('Mara')")
    page.click("[data-a=vNew]")
    page.click('[data-a=vWord][data-n="Sitting"]')
    assert "stool" in page.input_value("[data-ck=say]") and page.evaluate("C.pics.map(p => p.i)") == ["characters/mara/sheet.png"], "the same page as for the sheet, and the sheet is the reference"
    page.fill("[data-ck=say]", "")
    page.click("[data-a=sheetC]")
    page.locator("#cerr", has_text="Describe what the view shows").wait_for()
    page.fill("[data-ck=say]", "Lying on the floor, asleep")
    page.fill("[data-ck=vn]", "Asleep")
    page.click("[data-a=sheetC]")
    page.wait_for_function("C?.sheet && !C.busy")
    sent = comfy.made("picture")[-1]
    text = sent["picture"]["inputs"]["prompt"]
    assert "Lying on the floor, asleep." in text and "very same person" in text and "165 cm tall" in text and sent["image1"]["inputs"]["image"].endswith("characters/mara/sheet.png")
    assert not page.evaluate("ast('Mara').vs"), "only when it is saved"
    page.click("[data-a=saveC]")
    assert page.evaluate("ast('Mara').vs.map(v => v.n)") == ["Asleep"] and page.locator(".asv .vsi").count() == 2
    # or a picture you have
    page.click("[data-a=vNew]")
    page.fill("[data-ck=vn]", "Found")
    page.click("[data-a=saveC]")
    page.locator("#cerr", has_text="Make the view first").wait_for()
    page.click("[data-a=outC]")
    add_reference(page)
    page.click('[data-a=picC][data-i="props/lamp.png"]')
    page.click("[data-a=saveC]")
    page.wait_for_function("ast('Mara').vs.length == 2 && ast('Mara').vs[1].i == 'props/lamp.png'")
    seen = page.evaluate("""() => {const c = n => ({width: 40, height: 80, n}); ast('Lamp').vs.forEach(v => cuts[v.i] = [c(v.n)]); cuts['props/lamp.png'] = [c('own')]; const a = ast('Lamp'), p = {x: 0, y: 0, z: 0, t: 0, h: .4};
        return [[0, .5, 3], [3, .5, 0], [-3, .5, 0], [0, .5, -3], [0, 3, .5]].map(e => {const s = propCut(a, p, {e}); return [s.c.n, s.flip]})}""")
    assert seen == [["own", False], ["From the side", True], ["From the side", False], ["From the back", False], ["From above", False]]


def test_each_model_offers_the_sizes_it_can_do(studio):
    page, _ = studio.open(*placed())
    page.evaluate("PM = [{id: 'qwen', name: 'Qwen'}, {id: 'pimage', name: 'P-Image'}]; delete film.pm; view('Lamp')")
    page.click("[data-a=editA]")
    sizes = "[...document.querySelectorAll('[data-mp] option')].map(o => +o.value)"
    assert page.input_value("[data-pm]") == "pimage" and page.input_value("[data-mp]") == "2" and page.evaluate(sizes) == [1, 1.5, 2, 3, 4]
    page.select_option("[data-mp]", "4")
    page.select_option("[data-pm]", "qwen")
    assert page.input_value("[data-mp]") == "2" and page.evaluate(sizes) == [1, 1.5, 2]
    page.click("[data-a=backC]")
    page.evaluate("delete film.pm; delete film.mp; view('Mara')")
    page.click("[data-a=editA]")
    assert page.input_value("[data-pm]") == "qwen" and page.input_value("[data-mp]") == "2"


def test_clothes_belong_to_one_view(studio, comfy):
    data, files = placed()
    data["assets"][0].update(look="Red hair", wear="Grey coat", tall=1.7)
    page, _ = studio.open(data, files)
    page.evaluate("view('Mara')")
    page.click("[data-a=vNew]")
    assert page.locator(".edt .fields>*>span, .edt .fields label>span:first-child").all_inner_texts()[:3] == ["Label", "What the view shows", "Wardrobe"] and page.input_value("[data-ck=wear]") == "Grey coat"
    page.fill("[data-ck=vn]", "At night")
    page.fill("[data-ck=wear]", "Blue pyjamas")
    page.click("[data-a=sheetC]")
    page.wait_for_function("C?.sheet && !C.busy")
    text = comfy.made("picture")[-1]["picture"]["inputs"]["prompt"]
    assert "other clothes. Wardrobe: Blue pyjamas." in text and "Red hair." in text and "170 cm tall" in text
    page.click("[data-a=saveC]")
    assert page.evaluate("[ast('Mara').wear, ast('Mara').vs[0].wear]") == ["Grey coat", "Blue pyjamas"]
    assert "Blue pyjamas" in page.locator(".asv").inner_text() and "Grey coat" not in page.locator(".asv").inner_text()
    # each frame tells which view it uses, and can use another one
    assert page.evaluate("views(ast('Mara')).length") == 1, "other clothes are not sent unless a frame asks for them"
    row = page.locator(".usd li").first
    assert row.locator("option:checked").inner_text() == "Character sheet"
    row.locator("select").select_option(label="At night")
    night = page.evaluate("ast('Mara').vs[0].i")
    assert page.evaluate("[ast('Mara').vs[0].multi, !!refs('frame', 1).find(a => a.k == 'Mara').one]") == ["body", False], "a turntable is a sheet for the frame as well"
    assert page.evaluate("[frames[0].vw.Mara, refs('frame', 1).find(a => a.k == 'Mara').i, refs('frame', 1).find(a => a.k == 'Mara').wear, refs('frame', 2).find(a => a.k == 'Mara').wear]") == [night, night, "Blue pyjamas", "Grey coat"]
    assert night in str(page.evaluate("clipReq([frames[0]]).refs")) and "characters/mara/sheet.png" not in str(page.evaluate("clipReq([frames[0]]).refs"))
    both = page.evaluate("clipReq([frames[0], frames[1]]).prompt")
    assert all(w in both for w in ("the character sheet, wearing Grey coat", "At night, wearing Blue pyjamas", 'as in the view "At night"', 'as in the view "Character sheet"', "the clothes of the view named for each moment")), both
    # Edit opens the view that is shown
    page.click("[data-a=editA]")
    assert page.input_value("[data-ck=vn]") == "At night" and page.input_value("[data-ck=wear]") == "Blue pyjamas"
    page.fill("[data-ck=wear]", "Red pyjamas")
    page.click("[data-a=saveC]")
    assert page.evaluate("[ast('Mara').vs.length, ast('Mara').vs[0].wear, ast('Mara').wear, ast('Mara').look]") == [1, "Red pyjamas", "Grey coat", "Red hair"]
    page.click("[data-a=undoS]")
    assert page.evaluate("ast('Mara').vs[0].wear") == "Blue pyjamas" and not page.locator("[data-a=undoS]").count()


def test_weight_and_width_are_told_to_the_models(studio, comfy):
    page, _ = studio.open(*placed())
    in_place(page)
    page.evaluate("view('Lamp')")
    assert [t for t in page.locator(".dims label").all_inner_texts()] == ["Height, cm", "Width, cm", "Weight, kg"]
    for k, v in (("cm", "40"), ("w", "25.5"), ("kg", "1.2")):
        page.fill(f"[data-as={k}]", v)
    page.click("[data-a=keepS]")
    page.wait_for_function("!MK && ast('Lamp').i != 'props/lamp.png' && !jobs.length")
    assert "In reality it is 40 cm tall, is 25.5 cm wide and weighs 1.2 kg." in comfy.made("picture")[-1]["picture"]["inputs"]["prompt"]
    assert page.evaluate("[ast('Lamp').tall, ast('Lamp').wide, ast('Lamp').kg]") == [.4, .255, 1.2]
    # every size is in the prompt of the video and in both kinds of picture prompts, but old clips stay valid
    page.evaluate("setTall('Mara', 1.7); assets.find(a => a.n == 'Mara').kg = 62; null")
    mara, lamp = "Mara is 170 cm tall and weighs 62 kg.", "Lamp is 40 cm tall, is 25.5 cm wide and weighs 1.2 kg."
    assert all(x in page.evaluate("clipReq(clipOf(fi(1))).prompt") and x in page.evaluate("picReq(fi(1), 'one').text") for x in (mara, lamp))
    page.evaluate("putOn(fi(1), assets.find(a => a.n == 'Lamp')); null")
    shown = page.evaluate("picAsk(fi(1)) + stageText(fi(1)).text")
    assert "170 cm tall, 62 kg" in shown and "40 cm tall, 25.5 cm wide, 1.2 kg" in shown, shown
    assert page.evaluate("(() => {const k = baseOf(clipOf(fi(1))); assets.find(a => a.n == 'Mara').kg = 70; return k == baseOf(clipOf(fi(1)))})()")
    page.click("#svr [data-a=undoS]")
    assert page.evaluate("[ast('Lamp').i, ast('Lamp').wide || 0, ast('Lamp').kg || 0]") == ["props/lamp.png", 0, 0]
    page.evaluate("view('Mara')")
    assert page.locator(".dims label").count() == 2 and page.locator("[data-as=w]").count() == 0


def test_an_asset_is_deleted_with_everything_of_it(studio):
    data, files = placed()
    data["assets"][0].update(vs=[{"i": "characters/mara/night.png", "n": "At night"}], vers=[{"i": "characters/mara/old.png"}, {"i": "characters/mara/sheet.png"}])
    data["frames"][0].update(how={"Mara": "wet"}, vw={"Mara": "characters/mara/night.png"})
    files = {**files, "characters/mara/night.png": made.png(), "characters/mara/old.png": made.png()}
    page, id = studio.open(data, files)
    in_place(page)
    home = os.path.join(INPUT, "storyboard", id)
    page.evaluate("view('Mara')")
    page.click("[data-a=delA]")
    text = page.locator("#dlg").inner_text()
    assert "all its versions" in text and "3 files" in text and "frames 1, 2 and 3" in text, text
    page.click("#dlg [data-a=view]")
    assert page.input_value("[data-as=n]") == "Mara", "Cancel changes nothing"
    page.click("[data-a=delA]")
    page.click("[data-a=delA2]")
    page.locator("#note", has_text="Mara is deleted.").wait_for()
    assert not any(os.path.exists(os.path.join(home, "characters", "mara", n)) for n in ("sheet.png", "night.png", "old.png")) and os.path.isfile(os.path.join(home, "props", "lamp.png"))
    now = saved(page)
    assert not any(a["n"] == "Mara" for a in now["assets"]) and "characters/mara" not in str(now["assets"])
    f = now["frames"][0]
    assert "Mara" not in f["stage"]["who"] and not f["how"] and not f["vw"] and all("Mara" not in x["chars"] + x["refs"] for x in now["frames"]) and "Mara" not in now["film"]["refs"]


def test_all_previous_versions_of_a_frame_can_be_deleted(studio):
    data, files = placed()
    data["frames"][0].update(img="frames/two.png", vers=["frames/one.png", "frames/two.png", "frames/three.png"], v=1)
    page, id = studio.open(data, {**files, **{f"frames/{n}.png": made.png(size=(1376, 736)) for n in ("one", "two", "three")}})
    here = lambda n: os.path.isfile(os.path.join(INPUT, "storyboard", id, "frames", n + ".png"))
    page.evaluate("zoomF(fi(1))")
    order = page.locator("#dlg .row [data-a^=delV]")
    assert [order.nth(n).get_attribute("data-a") for n in range(order.count())] == ["delVs", "delVz"]
    page.click("[data-a=delVs]")
    page.click("[data-a=delV0]")
    assert page.evaluate("fi(1).vers.length") == 3
    page.evaluate("zoomF(fi(1))")
    page.click("[data-a=delVs]")
    assert "The other 2 pictures are deleted" in page.locator("#dlg").inner_text()
    page.click("[data-a=delV2]")
    page.locator("#note", has_text="2 versions are deleted.").wait_for()
    assert [here(n) for n in ("one", "two", "three")] == [False, True, False]
    f = saved(page)["frames"][0]
    assert f["vers"] == ["frames/two.png"] and f["v"] == 0 and f["img"] == "frames/two.png"
    page.evaluate("zoomF(fi(1))")
    assert page.locator("#dlg [data-a^=delV]").count() == 0, "nothing to delete with one version"


def test_a_frame_tells_when_somebody_has_changed(studio):
    data, files = placed()
    data["assets"][0]["vers"] = [{"i": "characters/mara/old.png"}, {"i": "characters/mara/sheet.png"}]
    data["frames"][0].update(img="frames/one.png", vers=["frames/one.png"], v=0)
    page, _ = studio.open(data, {**files, "characters/mara/old.png": made.png(), "frames/one.png": made.png(size=(1376, 736))})
    card(page, 1).click()
    assert page.locator(".nwi").count() == 0
    page.evaluate("setVersion('Mara', assets[0].vers[0])")
    page.hover("#insp .nwr .nwi")
    assert page.locator("#tip").inner_text().startswith("Mara has changed.") and page.locator(".nwi").count() == 1
    page.hover("#insp h2, #insp .rt")
    assert page.locator("#tip").count() == 0
    page.evaluate("setVersion('Mara', assets[0].vers[1])")
    assert page.locator(".nwi").count() == 0, "the former version is back"
    page.evaluate("setVersion('Mara', assets[0].vers[0]); rename('Mara', 'Maria'); draw()")
    assert page.locator(".nwi").count() == 1
    page.evaluate("newPic(fi(1), 'frames/a.png'); draw()")
    assert page.locator(".nwi").count() == 0, "a new picture shows the new version"
    tall = page.evaluate("[...document.querySelectorAll('#insp .sec.cl')].map(e => [Math.round(e.getBoundingClientRect().top), Math.round(e.getBoundingClientRect().bottom)])")
    assert all(a[1] == b[0] for a, b in zip(tall, tall[1:])), "no gaps between the rows"


def test_single_versions_can_be_deleted(studio):
    data, files = placed()
    data["assets"][0]["vers"] = [{"i": "characters/mara/old.png"}, {"i": "characters/mara/sheet.png"}]
    data["frames"][0].update(img="frames/two.png", vers=["frames/one.png", "frames/two.png", "frames/three.png"], v=1)
    files = {**files, "characters/mara/old.png": made.png(), **{f"frames/{n}.png": made.png(size=(1376, 736)) for n in ("one", "two", "three")}}
    page, id = studio.open(data, files)
    here = lambda f: os.path.isfile(os.path.join(INPUT, "storyboard", id, *f.split("/")))

    # of an asset: Cancel keeps it, and the one in use gives its place to the other
    page.evaluate("view('Mara')")
    page.click("[data-a=delV][data-n='1']", force=True)
    assert "This version is in use. Version 1 takes its place" in page.locator("#dlg").inner_text()
    page.click("[data-a=delV0]")
    assert here("characters/mara/sheet.png") and page.locator(".vsi").count() >= 2
    page.click("[data-a=delV][data-n='1']", force=True)
    page.click("[data-a=delV2]")
    page.locator("#note", has_text="The version is deleted.").wait_for()
    assert not here("characters/mara/sheet.png") and here("characters/mara/old.png")
    assert page.evaluate("[ast('Mara').i, assets.find(a => a.n == 'Mara').vers.length]") == ["characters/mara/old.png", 1]
    assert page.locator("[data-a=delV]").count() == 0, "the last one stays"
    page.evaluate("dlg.close()")

    # of a frame, from the large picture: another one, then the one in use
    page.evaluate("zoomF(fi(1), 2)")
    page.click("[data-a=delVz]")
    page.click("[data-a=delV2]")
    page.wait_for_function("fi(1).vers.length == 2")
    assert page.evaluate("[fi(1).img, fi(1).v]") == ["frames/two.png", 1]
    page.evaluate("zoomF(fi(1))")
    page.click("[data-a=delVz]")
    page.click("[data-a=delV2]")
    page.wait_for_function("fi(1).vers.length == 1")
    f = saved(page)["frames"][0]
    assert f["img"] == "frames/one.png" and f["v"] == 0
    for _ in range(50):
        if not here("frames/two.png"):
            break
        page.wait_for_timeout(100)
    assert here("frames/one.png") and not here("frames/two.png") and not here("frames/three.png")


def test_a_new_description_makes_every_view_again(studio, comfy):
    data, files = placed()
    data["assets"][0].update(look="Red hair", wear="Grey coat", tall=1.7, vs=[{"i": "props/lamp.png", "n": "Sitting"}, {"i": "frames/a.png", "n": "My photo"}])
    data["frames"][0]["vw"] = {"Mara": "props/lamp.png"}
    page, _ = studio.open(data, files)
    page.evaluate("view('Mara')")
    assert not page.locator("[data-a=keepS]").count() and page.locator(".vown [data-a=editA]").count() == 1
    page.fill("[data-as=look]", "Brown hair")
    assert page.locator("[data-a=keepS]").inner_text() == "Save and regenerate views"
    page.click("[data-a=dropS]")
    assert page.input_value("[data-as=look]") == "Red hair"
    page.fill("[data-as=look]", "Brown hair")
    page.fill("[data-as=cm]", "175")
    page.click("[data-a=keepS]")
    page.locator(".asv .vb", has_text="Regenerating views, 1 of 2").wait_for()
    page.wait_for_function("!MK && ast('Mara').i != 'characters/mara/sheet.png' && !jobs.length")
    first, second = comfy.made("picture")[-2:]
    now = page.evaluate("[ast('Mara').i, ast('Mara').vs.map(v => v.i), frames[0].vw.Mara, ast('Mara').look, ast('Mara').tall]")
    assert all("Brown hair." in g["picture"]["inputs"]["prompt"] and "175 cm tall" in g["picture"]["inputs"]["prompt"] and "the description counts" in g["picture"]["inputs"]["prompt"] for g in (first, second))
    assert "stool" in second["picture"]["inputs"]["prompt"] and second["image1"]["inputs"]["image"].endswith(now[0]), "the views follow the new sheet"
    assert now[1][0] != "props/lamp.png" and now[1][1] == "frames/a.png" and now[2] == now[1][0] and now[3:] == ["Brown hair", 1.75]
    page.click("#svr [data-a=undoS]")
    assert page.evaluate("[ast('Mara').i, ast('Mara').vs.map(v => v.i), frames[0].vw.Mara, ast('Mara').look, ast('Mara').tall]") == ["characters/mara/sheet.png", ["props/lamp.png", "frames/a.png"], "props/lamp.png", "Red hair", 1.7]


def test_a_new_name_goes_everywhere(studio):
    data, files = placed()
    data["frames"][0].update(ask="Mara and Maraike look at Mara's lamp", how={"Mara": "Mara is wet"})
    page, _ = studio.open(data, files)
    in_place(page)
    page.evaluate("""() => {const f = fi(1); f.img = 'frames/frame-1.png'; (f.made ??= {})[f.img] = picSig(f); for (const c of clips()) film.renders[heldKey(c)] = 'clips/a.mp4'; film.last = {key: filmKey(), file: 'film.mp4'}; draw(); view('Mara')}""")
    page.fill("[data-as=n]", "Lamp")
    page.click("[data-a=keepS]")
    page.locator("#aerr", has_text="already used").wait_for()
    page.fill("[data-as=n]", "Ana")
    page.click("[data-a=keepS]")
    page.locator("#dlg h2", has_text="Ana").wait_for()
    assert page.evaluate("[fi(1).ask, fi(1).how.Ana, 'Mara' in fi(1).stage.who, !!fi(1).stage.who.Ana, refs('frame', 1).some(x => x.k == 'Ana'), !!ast('Mara')]") == ["Ana and Maraike look at Ana's lamp", "Ana is wet", False, True, True, False]
    assert page.evaluate("!isOld(fi(1)) && clips().every(rendered) && film.last.key == filmKey()"), "nothing has to be made again"
    assert not any(a["n"] == "Mara" for a in saved(page)["assets"])


def test_a_prop_sheet_shows_the_side_that_fits(studio):
    data, files = placed()
    data["assets"][1]["made"] = {"n": "Lamp", "look": "", "wear": "", "pm": "qwen", "pics": [], "prompt": "", "sheet": 1, "forms": "open, folded"}
    files["props/lamp.png"] = made.prop_sheet()
    page, _ = studio.open(data, files)
    seen = page.evaluate("""async () => {const a = ast('Lamp'), L = await cutOuts(a.i, true), p = {x: 0, y: 0, z: 0, t: 0, h: .4}; cuts[a.i] = L;
        return [L.length, [[0, .5, 3], [3, .5, 0], [0, .5, -3], [0, 3, .5]].map(e => L.indexOf(propCut(a, p, {e}).c))]}""")
    assert seen == [4, [0, 1, 2, 3]], "the upper row only: front, side, back, top"
    assert "shows from several sides" in page.evaluate("thing(ast('Lamp'), '<image2>')")
    page.evaluate("view('Lamp')")
    assert "open, folded" in page.locator("#dlg").inner_text() and page.locator("#dlg", has_text="Prop sheet").count()
    page.click("[data-a=editA]")
    assert page.input_value("[data-ck=forms]") == "open, folded"


def test_a_dragged_joint_stays_human(studio):
    page, _ = studio.open(*placed())
    far = page.evaluate("Object.values(POSES).map(([, , J]) => Math.max(...human(J).map((q, i) => V3.len(V3.sub(q, J[i])))))")
    assert max(far) < .04, "the poses of the app are possible"
    arm = page.evaluate("""() => {const J = POSES.stand[2].map(q => [...q]); J[3] = [-.25, 1.3, -.25]; J[4] = [-.25, 1.04, -.25]; const o = human(J), again = human(o); return {hand: V3.len(V3.sub(o[4], J[4])), moved: V3.len(V3.sub(o[3], J[3])), twice: V3.len(V3.sub(again[3], o[3]))}}""")
    assert arm["hand"] < .01 and arm["moved"] > .08 and arm["twice"] < .01
    knee = page.evaluate("() => {const J = POSES.stand[2].map(q => [...q]); J[9] = [-.11, .5, -.25]; J[10] = [-.11, .15, 0]; return human(J)[9][2]}")
    assert knee > -.12, "a knee does not bend backwards"


def test_the_seed_is_kept_for_the_whole_film(studio, comfy):
    page, _ = studio.open(three(), FILES)
    card(page, 1).click()
    assert page.input_value("[data-seed]") == str(page.evaluate("SEED"))
    page.fill("[data-seed]", "77")
    page.keyboard.press("Tab")
    page.evaluate("fi(1).ask = 'Mara waits.'; A.gen(); null")
    page.wait_for_function("!jobs.length && fi(1).img == 'frames/frame-1.png'")
    assert '77' in str([n["inputs"].get("seed", n["inputs"].get("noise_seed")) for n in comfy.made("picture")[-1].values()]) and saved(page)["film"]["seed"] == 77
    page.evaluate("zoomF(fi(1))")
    assert "seed 77" in page.locator("#zfn").inner_text().lower()


def test_the_seed_of_an_asset_can_be_seen_and_changed(studio, comfy):
    page, _ = studio.open(*placed())
    sent = lambda: int(next(v for n in comfy.made("picture")[-1].values() for k, v in n["inputs"].items() if k in ("seed", "noise_seed")))
    def make():
        n = len(comfy.jobs)
        page.click("[data-a=sheetC]")
        page.wait_for_function("C && !C.busy && !jobs.length")
        assert len(comfy.jobs) > n and sent() == int(page.input_value("[data-cseed]"))
        return sent()
    page.evaluate("view('Mara')")
    page.click("[data-a=editA]")
    page.fill("[data-ck=wear]", "Blue coat")
    page.fill("[data-cseed]", "1234")
    assert make() == 1234, "the number that was typed"
    assert make() != 1234, "nothing changed, so the same number would only make the same picture"
    page.fill("[data-cseed]", "77")
    page.fill("[data-ck=wear]", "Red coat")
    assert make() == 77
    page.fill("[data-cseed]", "-5")
    page.keyboard.press("Tab")
    assert page.input_value("[data-cseed]") == "77"
    page.click("[data-a=saveC]")
    page.locator(".vown", has_text="Seed").wait_for()
    assert "77" in page.locator(".vown").inner_text() and page.evaluate("ast('Mara').made.seed") == 77
    page.click("[data-a=editA]")
    assert page.input_value("[data-cseed]") == "77"
    page.click("[data-a=rollC]")
    assert page.input_value("[data-cseed]") != "77"


def test_a_new_character_is_a_turntable_or_one_picture(studio, comfy):
    page = posing_page(studio)
    page.evaluate("newThing('Character', () => dlg.close())")
    turn = page.locator("[data-cturn]")
    assert turn.input_value() == "body" and turn.locator("option").all_inner_texts() == ["Single", "Turntable"]
    assert not page.locator("[data-ck=how]").count(), "nothing to say yet about how frames use somebody new"
    for name, kind in (("Ivo", "Turntable"), ("Eva", "Single")):
        page.evaluate("newThing('Character', n => view(n))")
        page.fill("[data-ck=n]", name)
        page.fill("[data-ck=look]", "Old and grey")
        if kind == "Single":
            page.evaluate("C.pics = [{i: 'props/lamp.png', use: ''}]; charPage()")
        turn.select_option(label=kind)
        page.click("[data-a=sheetC]")
        page.wait_for_function("C?.sheet && !C.busy")
        text = comfy.made("picture")[-1]["picture"]["inputs"]["prompt"]
        assert ("Six full-body views in one row" in text) == (kind == "Turntable") and ("seen one time, from the front" in text) == (kind == "Single"), text
        page.click("[data-a=saveC]")
        page.wait_for_function("n => assets.some(a => a.n == n)", arg=name)
        assert page.evaluate("n => !!ast(n).one", name) == (kind == "Single")
        # opened again it is still the same kind
        page.click("[data-a=editA]")
        assert turn.input_value() == ("body" if kind == "Turntable" else "")
        page.click("#dlg [data-a=backC], #dlg [title=Back]")
    # one picture can become a sheet, and Undo brings it back
    page.click("[data-a=editA]")
    turn.select_option(label="Turntable")
    page.click("[data-a=sheetC]")
    page.wait_for_function("!C.busy && !jobs.length")
    page.click("[data-a=saveC]")
    page.wait_for_function("!ast('Eva').one")
    page.click("[data-a=undoS]")
    assert page.evaluate("ast('Eva').one")


def test_the_columns_scroll_and_the_windows_do_not(studio):
    page = posing_page(studio)
    page.evaluate("newView('Mara')")
    edge = lambda q: (lambda b: (b["x"], b["x"] + b["width"]))(page.locator(q).first.bounding_box())
    see, field, last = (edge(q) for q in (".edt .vb", ".cols3 [data-ck=vn]", ".mkr [data-pm]"))
    assert abs(see[0] - field[0]) < 1 and abs(see[1] - last[1]) < 1, "in line with the picture"
    assert all(page.evaluate("n => {const e = document.querySelector(`.cols3>div:nth-child(${n})`), s = getComputedStyle(e), clip = document.querySelector('.asv.edt').getBoundingClientRect(), b = e.getBoundingClientRect(); return parseFloat(s.paddingLeft) >= 4 && parseFloat(s.paddingRight) >= 14 && b.left >= clip.left && b.right <= clip.right}", n) for n in (1, 2, 3)), "room for the outline and the scrollbar"
    page.set_viewport_size({"width": 1300, "height": 620})
    rolls = "q => {const e = document.querySelector(q); e.scrollTop = 40; return e.scrollTop}"
    page.evaluate("view('Mara')")
    assert page.evaluate(rolls, "#dlg .asv>div+div") == 40 and page.evaluate(rolls, "#dlg") == 0
    page.evaluate("view('Mara')")
    assert page.evaluate("document.querySelector('#dlg .asv>div+div').scrollTop") == 40, "it stays where it was"
    page.evaluate("newView('Mara')")
    assert [page.evaluate(rolls, q) for q in ("#dlg", ".asv.edt", ".cols3>.fields")] == [0, 0, 40]
    page.evaluate("charPage()")
    assert [page.evaluate("q => document.querySelector(q).scrollTop", f".cols3>div:nth-child({n})") for n in (1, 2)] == [40, 0]


def test_a_face_sheet_and_a_sheet_of_all_angles(studio, comfy):
    data, files = placed()
    page, _ = studio.open(data, files)
    page.evaluate("PM = [{id: 'qwen', name: 'Qwen'}, {id: 'pimage', name: 'P-Image'}]; view('Mara')")
    words = lambda: str([n["inputs"].get("prompt", n["inputs"].get("text")) for n in comfy.made("picture")[-1].values()])
    for name, say in (("Face close-ups", "Eight head-and-shoulders portraits"), ("All angles", "Six full-body views in one row")):
        page.click("[data-a=vNew]")
        page.click(f"[data-a=vWord][data-n='{name}']")
        assert page.input_value("[data-ck=vn]") == name and page.locator("[data-mp]").input_value() == "2"
        assert page.locator("[data-cturn] option:checked").inner_text() == {"All angles": "Turntable"}.get(name, "Grid") and not page.locator(".mkr small").count()
        assert page.locator("[data-pm]").first.input_value() == "qwen", "the model that keeps skin and hair real"
        page.click("[data-a=sheetC]")
        page.wait_for_function("C && !C.busy && !jobs.length")
        assert say in words() and "Brown hair" in words() and "not a sheet" not in words()
        page.click("[data-a=saveC]")
        page.wait_for_function("n => ast('Mara').vs?.some(v => v.n == n)", arg=name)
    assert page.evaluate("ast('Mara').vs.map(v => v.multi)") == ["face", "body"]
    # a frame can use the turntable, which is a sheet like the first one, but not the portraits. A sheet stays one when it is edited
    assert page.locator("select[data-fv]").first.locator("option").all_inner_texts()[1:] == ["All angles"]
    assert page.evaluate("fitView(fi(1), ast('Mara')).i") == "characters/mara/sheet.png"
    page.evaluate("newView('Mara', 1)")
    page.fill("[data-ck=wear]", "Yellow raincoat")
    page.click("[data-a=sheetC]")
    page.wait_for_function("C && !C.busy && !jobs.length")
    assert "Wardrobe: Yellow raincoat." in words() and "Face reference sheet" in words()
    # another choice makes it a normal view again
    page.click("[data-a=vWord][data-n='The back']")
    assert page.evaluate("C.multi || ''") == ""


def test_people_and_things_look_lifelike_in_the_style_of_the_film(studio, comfy):
    data, files = placed()
    page, _ = studio.open(data, files)
    page.evaluate("PM = [{id: 'qwen', name: 'Qwen'}, {id: 'pimage', name: 'P-Image'}]")
    asked = page.evaluate
    asked("window.testAsks = []; const a0 = api; api = (u, b, ...r) => { if (/picture/.test(u)) testAsks.push(b); return a0(u, b, ...r) }; 0")

    words = lambda b: sys.modules["anystudio"].pipeline.lifelike_words(b["lifelike"], b["drawn"], b["prompt"])  # what the node asks the second pass for

    def make(kind, before=""):
        asked(f"newThing('{kind}', () => close()); C.n = 'Ivo ' + testAsks.length; C.look = 'Old and grey'; {before}; charPage()")
        page.click("[data-a=sheetC]")
        page.wait_for_function("C && !C.busy && !jobs.length")
        return asked("testAsks.at(-1)")

    b = make("Character")
    assert "Six full-body views" in b["prompt"] and "messy strands" in b["prompt"] and "lifelike" not in b and b["width"] == 1856
    b = make("Character", "C.pm = 'pimage'")
    assert "messy strands" not in b["prompt"] and b["lifelike"] == "people" and "flyaway hairs" in words(b), "Qwen does it afterwards"
    b = make("Prop")
    assert "scratches" not in b["prompt"] and b["lifelike"] == "object" and "every day for years" in words(b)
    asked("newThing('Prop', () => close()); C.n = 'Cup'; C.look = 'Blue'; charPage()")
    page.uncheck("[data-creal]")
    page.click("[data-a=sheetC]")
    page.wait_for_function("C && !C.busy && !jobs.length")
    assert "lifelike" not in asked("testAsks.at(-1)") and asked("C.made.real") is False
    # a new thing is real, but not worn
    b = make("Prop", "C.look = 'A brand new red kettle'")
    assert "brand new, unused object" in words(b) and "every day for years" not in words(b)
    # a background has no such choice, and a drawn film has the same marks in its own style
    asked("newThing('Background', () => close())")
    assert page.locator("[data-creal]").count() == 0
    for style in ("Oil painting", "Flat 2D", "3D family film"):
        asked(f"film.art.style = '{style}'")
        b = make("Character")
        assert "messy strands" in b["prompt"] and "old scar" in b["prompt"] and "mended tear" not in b["prompt"] and "unretouched photograph" not in b["prompt"], style
        assert page.locator("[data-creal]").is_checked()
    assert "mended tear" in make("Character", "C.wear = 'old wool sweater'")["prompt"], "only old clothes are torn"
    b = make("Prop")
    assert "scratches" in words(b) and "Keep the art style" in words(b) and "unretouched" not in words(b)
    assert not words(make("Prop", "C.look = 'An unused cup'")), "it is clean as it is"


def test_face_close_ups_start_from_the_photograph(studio):
    data, files = placed()
    made = lambda i: {"n": "Mara", "look": "", "wear": "", "pics": [{"i": i, "use": ""}], "prompt": "x"}
    data["assets"][0].update(made=made("characters/mara/old.png"), vers=[{"i": "characters/mara/old.png", "made": made("characters/mara/photo.jpeg")}, {"i": "characters/mara/sheet.png"}])
    page, _ = studio.open(data, {**files, "characters/mara/old.png": files["characters/mara/sheet.png"], "characters/mara/photo.jpeg": files["characters/mara/sheet.png"]})
    page.evaluate("view('Mara'); newView('Mara')")
    pics = lambda: page.evaluate("C.pics.map(p => [p.i, p.use])")
    sheet = ["characters/mara/sheet.png", ""]
    assert pics() == [sheet]
    page.click("[data-a=vWord][data-n='Face close-ups']")
    assert pics() == [["characters/mara/photo.jpeg", ""], [sheet[0], "the clothes"]]
    page.click("[data-a=vWord][data-n='All angles']")
    assert pics() == [sheet]
    assert page.evaluate("[photoOf({made: {pics: [{i: 'characters/a/sheet-4.png', use: ''}]}}), photoOf({})]") == ["", ""]
    # what was made before Lifelike gets the best model for people when it is made again, and later choices stay
    assert page.evaluate("[asMade({t: 'Character'}, {pm: 'pimage'}, 2), asMade({t: 'Character'}, {pm: 'pimage', real: true}, 2)]") == [{"mp": 2}, {"pm": "pimage", "mp": 1}]


def test_the_camera_takes_front_side_and_back_from_six_views(studio):
    page, _ = studio.open(*placed())
    widths = page.evaluate("""async () => {
        const c = document.createElement('canvas'); c.width = 1200; c.height = 600
        const g = c.getContext('2d'); g.fillStyle = '#ddd'; g.fillRect(0, 0, 1200, 600); g.fillStyle = '#224'
        ;[100, 90, 40, 110, 60, 80].forEach((w, i) => g.fillRect(40 + i * 195, 50, w, 480))
        const i = await upload('camera', await png(c), 'six.png', '1')
        return (await cutOuts(i)).map(x => x.width)
    }""")
    assert [round(w, -1) for w in widths] == [100, 60, 110]


def test_an_older_character_shows_its_description(studio, comfy):
    data = three()
    data["assets"][0].update(look="Red <b>hair</b>", wear="Coat")
    page, _ = studio.open(data, FILES)
    page.evaluate("n => view(n)", data["assets"][0]["n"])
    assert page.input_value("[data-as=look]") == "Red <b>hair</b>" and "Coat" in page.locator("#dlg").inner_text()


def placed():
    """Mara and a lamp in a room that has a picture. They belong to the film, not to the frame."""
    data = three()
    data["film"]["refs"] = ["Mara", "Lamp"]
    data["frames"][0].update(chars=[], ask="Mara is cooking.", cam={"yaw": 30, "pitch": 12, "dist": 4, "lens": 35})
    data["scenes"][0]["d"]["art"] = {"set": "Flat"}
    data["assets"] = [{"t": "Character", "n": "Mara", "i": "characters/mara/sheet.png", "look": "Brown hair, 165 cm tall"},
                      {"t": "Prop", "n": "Lamp", "i": "props/lamp.png"}, {"t": "Background", "n": "Flat", "i": "backgrounds/flat.png"}]
    return data, {**FILES, "characters/mara/sheet.png": made.sheet(), "props/lamp.png": made.png(), "backgrounds/flat.png": made.png(size=(1376, 736))}


def in_place(page):
    """Opens the camera of frame 1 and waits until everybody stands in the real place."""
    card(page, 1).click()
    page.click("[data-a=utab][data-t=cam]")
    page.wait_for_function("staged(fi(1)) && !jobs.length")
    page.evaluate("stageAuto(fi(1), true); null")  # as the first picture does
    page.wait_for_function("staged(fi(1)) && !jobs.length && fi(1).stage.who.Mara?.said && cuts['props/lamp.png'] !== null && pics['backgrounds/flat.png'] && shapes[staged(fi(1)).room.shape]")


def pull(page, start, end):
    page.mouse.move(*start)
    page.mouse.down()
    page.mouse.move(*end, steps=4)
    page.mouse.up()


def test_the_real_place_is_the_normal_camera(studio, comfy):
    page, _ = studio.open(*placed())
    in_place(page)
    who = page.evaluate("fi(1).stage.who")
    assert list(who) == ["Mara"] and who["Mara"]["h"] == 1.65, "characters come by themselves, a prop when you place it"
    assert who["Mara"]["ps"] == "work", "the pose that fits the text"
    asked = len(comfy.jobs)
    page.evaluate("fi(1).ask = 'Mara runs.'; stageAuto(fi(1)); null")
    assert page.evaluate("fi(1).stage.who") == who and len(comfy.jobs) == asked, "after that nobody moves by themselves"

    # drag her over the floor, the empty view to turn the camera, and with Shift to slide it
    page.evaluate("(() => {const f = fi(1); f.cam = {yaw: 0, pitch: 12, dist: 4, lens: 24, ty: 1}; Object.assign(f.stage.who.Mara, {x: 0, z: 0, t: 0, ps: 'stand'}); f.stage.sel = ''; camDone(f)})()")
    b = page.locator(".cv canvas").bounding_box()
    at = lambda x, y: (b["x"] + b["width"] * x, b["y"] + b["height"] * y)
    pull(page, at(.5, .5), at(.6, .5))
    page.keyboard.down("Shift")
    pull(page, at(.1, .2), at(.2, .2))
    page.keyboard.up("Shift")
    page.click("[data-a=lookSet]")
    f = page.evaluate("fi(1)")
    assert f["stage"]["who"]["Mara"]["x"] > .3 and abs(f["stage"]["who"]["Mara"]["z"]) < .1
    assert f["cam"]["yaw"] == 0 and f["cam"]["tx"] < -.2, "slid, not turned"
    pull(page, at(.1, .2), at(.2, .2))
    page.click("[data-a=lookSet]")
    assert page.evaluate("fi(1).cam.yaw") != 0

    # a pose from the list, then a hand by hand
    page.evaluate("(() => {const f = fi(1); f.cam = {yaw: 0, pitch: 5, dist: 3, lens: 24, ty: 1}; Object.assign(f.stage.who.Mara, {x: 0, z: 0, t: 0}); f.stage.sel = 'Mara'; camDone(f)})()")
    page.fill("#posein", "Crouch")
    page.press("#posein", "Enter")
    assert page.evaluate("poseSays(fi(1).stage.who.Mara)").startswith("crouches low")
    page.fill("#posein", "stand")
    page.click("[data-pose] button")
    b = page.locator(".cv canvas").bounding_box()
    x, y = page.evaluate("(() => {const q = gripsOf(fi(1), 1000, 1000 / AR()).find(q => q.n == 'Left hand'); return [q.x / 1000, q.y * AR() / 1000]})()")
    pull(page, at(x, y), at(x + .05, y - .45))
    mara = page.evaluate("fi(1).stage.who.Mara")
    assert mara["j"][7][1] > 1.6 and mara["j"][4] == [-.24, .88, .06] and mara["x"] == 0, "only this arm moved"
    assert page.evaluate("poseSays(fi(1).stage.who.Mara)") == "stands, with the left arm raised"

    # after that a click moves nothing, and dragging the body does not make her jump
    b = page.locator(".cv canvas").bounding_box()
    body = page.evaluate("(() => {const g = gripsOf(fi(1), 1000, 1000 / AR()), y = n => g.find(q => q.n == n).y, q = g.find(q => q.n == 'Hips'); return [q.x / 1000, (y('Chest') * .45 + y('Hips') * .55) * AR() / 1000]})()")
    page.mouse.click(*at(*body))
    page.mouse.move(*at(.9, .9))
    assert page.evaluate("fi(1).stage.who.Mara") == mara, "a click"
    drag_by = 12
    x, y = at(*body)
    pull(page, (x, y), (x + drag_by, y))
    moved = page.evaluate("fi(1).stage.who.Mara")
    assert 0 < moved["x"] < .25 and abs(moved["z"]) < .05 and moved["j"] == mara["j"], "only as far as the mouse"

    # the point on the face turns the head and nothing else
    x, y = page.evaluate("(() => {const q = gripsOf(fi(1), 1000, 1000 / AR()).find(q => q.n == 'Head'); return [q.x / 1000, q.y * AR() / 1000]})()")
    x, y = at(x, y)
    pull(page, (x, y), (x + 40, y + 6))
    j = page.evaluate("fi(1).stage.who.Mara.j")
    assert j[1:] == mara["j"][1:] and j[0][0] > .05 and j[0][1] < 1.52, "to the right of the picture, and down"
    assert "The head is turned: Mara does not look at us but to the right edge" in page.evaluate("posedText(fi(1), castOf(fi(1)), 1344, 768).text")

    # the texture is the picture of the background, also when a model has already finished the place from this camera
    assert page.evaluate("""async () => {
        const f = fi(1), look = () => {const v = document.createElement('canvas'); v.width = 320; v.height = 180; drawStage(v, f); return v.toDataURL()}, was = look()
        loadPic('frames/a.png'); while (!pics['frames/a.png']) await sleep(20)
        f.stage.plate = {k: plateKey(f), i: 'frames/a.png'}
        const now = look(); delete f.stage.plate; return now == was}""")

    page.click("[data-a=whoOpen]")
    page.click('[data-a=stagePick][data-k="Lamp"]')
    page.fill("[data-sth=y]", "80")
    page.press("[data-sth=y]", "Tab")
    page.click('[data-a=stageTurn][data-t="45"]')
    page.click("[data-a=stageAim]")
    page.click("[data-a=lookSet]")
    f = page.evaluate("fi(1)")
    assert f["stage"]["who"]["Lamp"]["y"] == .8 and f["cam"]["tx"] == f["stage"]["who"]["Lamp"]["x"]
    page.click("[data-a=stageOut]")
    assert list(page.evaluate("fi(1).stage.who")) == ["Mara"]

    # only the look changes without the texture
    was = page.evaluate("JSON.stringify([fi(1), picSig(fi(1))])")
    look = "document.querySelector('.cv canvas').toDataURL()"
    before = page.evaluate(look)
    page.click("[data-bare]")
    assert page.evaluate("film.bare") is True and page.evaluate(look) != before
    assert page.evaluate("JSON.stringify([fi(1), picSig(fi(1))])") == was
    page.click("[data-a=stageHome]")
    assert page.evaluate("fi(1).cam.yaw == staged(fi(1)).room.cam.yaw && !fi(1).cam.tx")


def test_a_pose_in_words(studio, comfy):
    page, _ = studio.open(*placed())
    in_place(page)
    page.click("[data-a=whoOpen]")
    page.click('[data-a=stagePick][data-k="Mara"]')
    page.fill("#posein", "ties her shoe")
    page.press("#posein", "Enter")
    page.wait_for_function("fi(1).stage.who.Mara.say == 'ties her shoe'")
    graph = comfy.jobs[-1]
    assert "ties her shoe." in graph["text"]["inputs"]["prompt"] and "save" not in graph
    mara = page.evaluate("fi(1).stage.who.Mara")
    assert len(mara["j"]) == 14 and min(p[1] for p in mara["j"]) == .08, "she stands on the floor"
    assert "The pose in words: ties her shoe" in page.evaluate("posedText(fi(1), castOf(fi(1)), 1344, 768).text")
    count = len(comfy.jobs)
    page.evaluate("setPose(fi(1), 'Mara', 'ties her shoe'); null")
    assert len(comfy.jobs) == count, "the same words are not worked out twice"
    page.click("[data-a=poseAgain]")
    page.locator("#note", has_text="Mara has a new pose").wait_for()
    assert len(comfy.jobs) == count + 1, "another try at the same words"
    again = comfy.jobs[-1]
    assert again["text"]["inputs"]["prompt"] == graph["text"]["inputs"]["prompt"] and again != graph, "only the seed is new"
    page.evaluate("fi(1).stage.who.Mara.x = 2; null")
    page.click("[data-a=undel]")
    assert page.evaluate("fi(1).stage.who.Mara") == mara
    page.evaluate("fi(1).stage.who.Mara.x = 1; setPose(fi(1), 'Mara', 'Kneel'); null")
    assert page.evaluate("[fi(1).stage.who.Mara.ps, fi(1).stage.who.Mara.j ?? 0, fi(1).stage.who.Mara.say ?? 0]") == ["kneel", 0, 0]


def test_the_controls_float_beside_the_picture_of_a_frame(studio, comfy):
    page, _ = studio.open(*placed())
    in_place(page)
    page.set_viewport_size({"width": 1700, "height": 950})
    page.evaluate("fi(1).stage.sel = 'Mara'; draw()")
    box = lambda q: page.locator(q).bounding_box()
    pic, panel = box(".fcam .pic"), box(".fcam>.knobs")
    assert pic["x"] + pic["width"] < panel["x"] and pic["width"] > 500 and abs(pic["y"] - panel["y"]) < 2
    knobs, names = page.locator(".fcam>.knobs"), page.locator(".whob [data-a=stagePick]")
    assert [knobs.locator(q).count() for q in (".lens", "[data-net]", "[data-a=stageHome]", "#posein", "[data-a=stagePick]")] == [1, 1, 1, 1, 0]
    knobs.evaluate("e => e.scrollTop = 60")
    page.click('#insp [title="Turn right"]')
    assert knobs.evaluate("e => e.scrollTop") > 0, "the panel stays where it was"

    button = box("[data-a=whoOpen]")
    assert button["x"] - pic["x"] < 20 and pic["y"] + pic["height"] - button["y"] - button["height"] < 20 and not names.count()
    page.click("[data-a=whoOpen]")
    assert names.evaluate_all("L => L.map(b => b.dataset.k)") == ["Mara", "Lamp"]
    page.keyboard.press("Escape")
    assert not names.count() and page.evaluate("open"), "only the list closes"
    page.click("[data-a=whoOpen]")
    page.click("#gp")
    assert not names.count(), "a click elsewhere closes it"

    page.set_viewport_size({"width": 1000, "height": 950})
    pic, panel = box(".fcam .pic"), box(".fcam>.knobs")
    assert panel["y"] >= pic["y"] + pic["height"], "below the picture when there is no room beside it"


def test_ctrl_z_takes_back_what_was_done_to_a_figure(studio, comfy):
    page, _ = studio.open(*placed())
    in_place(page)
    who, back = "JSON.stringify([fi(1).stage.who, fi(1).stage.out || {}])", page.locator("[data-a=dollBack]")
    seen = [page.evaluate(who)]
    assert not back.count(), "nothing was done yet"

    def did():
        seen.append(page.evaluate(who))
        assert seen[-1] != seen[-2]

    x, y = page.evaluate("(() => {const c = document.querySelector('canvas[data-cam3]'), b = c.getBoundingClientRect(), q = spots(fi(1), c.width, c.height).find(q => q.a.n == 'Mara'); return [b.x + (q.x + q.w / 2) / c.width * b.width, b.y + (q.y + q.h / 2) / c.height * b.height]})()")
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x - 40, y, steps=4)
    page.keyboard.press("Control+z")
    page.mouse.up()
    did()
    page.click('#insp [title="Turn right"]')
    did()
    page.fill("#posein", "Sit")
    page.keyboard.press("Control+z")
    assert page.evaluate(who) == seen[-1], "in a text field it is the undo of the text"
    page.fill("#posein", page.locator("#poses option").nth(1).get_attribute("value"))
    page.click(".pose button:has-text('Set pose')")
    did()
    page.fill("[data-sth=h]", "150")
    page.locator("[data-sth=h]").blur()
    did()
    assert page.evaluate("ast('Mara').tall") == 1.5
    page.click("[data-a=stageOut]")
    did()
    page.click('#insp [data-a=lens][data-l="50"]')
    for n, was in enumerate(reversed(seen[:-1])):
        back.click() if n == 1 else page.keyboard.press("Control+z")
        assert page.evaluate(who) == was, n
    assert not back.count() and page.evaluate("ast('Mara').tall") != 1.5
    page.keyboard.press("Control+z")
    assert page.evaluate(who) == seen[0] and page.evaluate("fi(1).cam.lens") == 50, "the camera stays"


def test_ctrl_z_in_the_pose_of_a_view(studio, comfy):
    page = posing_page(studio)
    page.evaluate("newView('Mara')")
    page.click("[data-a=eyeTab][data-t=cam]")
    turn = "Object.values(C.eye.stage.who)[0].t || 0"
    was = page.evaluate(turn)
    page.click('#dlg [title="Turn right"]')
    assert page.evaluate(turn) != was
    page.keyboard.press("Control+z")
    assert page.evaluate(turn) == was and page.evaluate("dlg.open")


def test_places_and_poses_can_be_tried_again(studio, comfy):
    page, _ = studio.open(*placed())
    in_place(page)
    assert "sampling_mode.seed" not in comfy.jobs[-1]["ask"]["inputs"]
    page.evaluate("(() => {const f = fi(1); Object.assign(f.stage.who.Mara, {x: 3, hand: 1}); f.stage.sel = ''; camDone(f)})()")
    page.click("[data-a=whereAgain]")
    page.locator("#note", has_text="Everybody has a new place and pose").wait_for()
    ask = comfy.jobs[-1]["ask"]["inputs"]
    assert ask["sampling_mode"] == "on" and ask["sampling_mode.seed"] > 0
    assert page.evaluate("fi(1).stage.who.Mara.x") != 3
    page.click("[data-a=undel]")
    assert page.evaluate("[fi(1).stage.who.Mara.x, fi(1).stage.who.Mara.hand]") == [3, 1], "what was set by hand is not lost"

    # one person only
    page.evaluate("fi(1).stage.sel = 'Mara'; draw()")
    page.get_by_title("Find another place and pose for Mara").click()
    page.locator("#note", has_text="Mara has a new place and pose").wait_for()


def posing_page(studio):
    data, files = placed()
    data["assets"][0].update(look="Red hair", wear="Grey coat", tall=1.7)
    page, _ = studio.open(data, files)
    page.evaluate("PM.find(m => m.id == 'pimage').posed = true")
    return page


def test_a_character_view_has_a_pose_and_a_camera(studio, comfy):
    page = posing_page(studio)
    page.evaluate("newView('Mara')")
    page.click(".edt .chips [data-n=Sitting]")
    page.click("[data-a=eyeTab][data-t=cam]")
    assert page.input_value("#posein") == "Sit on a seat" and not page.locator("[data-cnet], canvas[data-six]").count()
    assert not page.locator("#dlg [data-a=stagePick], #dlg [data-a=stageOut], #dlg [data-sth=h], #dlg [data-bare]").count(), "nobody else and no place"
    assert page.locator("#dlg [data-pm]").is_visible(), "the model can always be chosen"
    page.click('#dlg [title="Turn right"]')
    page.click('#dlg [data-a=lens][data-l="50"]')
    page.click("[data-a=saveC]")
    assert "make the picture first" in page.inner_text("#cerr") and page.evaluate("dlg.open")
    page.click("[data-a=sheetC]")
    page.wait_for_function("C.sheet && !C.busy")
    job = comfy.jobs[-1]
    text, pics = job["picture"]["inputs"]["prompt"], [n["inputs"]["image"] for n in job.values() if n["class_type"] == "LoadImage"]
    assert "/camera/pose-" in pics[0] and len(pics) == 2, "the skeleton goes in as the first picture"
    assert "the person in <image2>, seen one time, turned a little to the" in text and "size of the skeleton in <image1>" in text and "Wardrobe: Grey coat." in text and "leggings" not in text
    assert not any(w in text for w in ("The pose:", "stands", "knee", "elbow")), "a pose is never told in words"
    made = page.evaluate("C.made.eye")
    assert made["who"]["t"] == 45 and made["cam"]["lens"] == 50
    page.click("[data-a=saveC]")
    page.wait_for_function("ast('Mara').vs?.length == 1")

    # opened again, the pose is still there, and a reset only touches the camera
    page.evaluate("newView('Mara', 1)")
    page.click("[data-a=eyeTab][data-t=cam]")
    assert page.evaluate("[C.eye.stage.who['@me'].t, C.eye.cam.lens]") == [45, 50]
    page.click("#dlg [data-a=stageHome]")
    assert page.evaluate("[C.eye.stage.who['@me'].t, C.eye.cam.lens]") == [45, 35]

    # the other models get the person first and the skeleton last
    page.evaluate("PM.push({id: 'klein', name: 'Klein'}); C.pm = 'klein'; charPage()")
    count = len(comfy.jobs)
    page.click("[data-a=sheetC]")
    page.wait_for_function("C.made.pm == 'klein' && !C.busy")
    job = next(j for j in comfy.jobs[count:] if j.get("picture", {}).get("inputs", {}).get("model") == "klein")
    built = comfy.inside(job)
    assert "size of the skeleton in <ref_image_1>" in built["picture.text"]["inputs"]["text"] and job["picture"]["inputs"]["drawn_pose"] and "/camera/pose-" in job["image2"]["inputs"]["image"]


def test_a_character_sheet_shows_one_pose_from_six_sides(studio, comfy):
    page = posing_page(studio)
    page.evaluate("view('Mara')")
    page.click("[data-a=editA]")
    page.click("[data-a=eyeTab][data-t=cam]")
    page.fill("#posein", "Arms up")
    page.click("#dlg [data-pose] button")
    six = page.evaluate("dollsOf(C, 1344, 768).map(({b, k, dx, dy, box}) => [b.x * k + dx, b.y * k + dy, (b.x + b.w) * k + dx, (b.y + b.h) * k + dy, ...box])")
    assert len(six) == 6 and all(x <= l and y <= t and r <= x + w and u <= y + h for l, t, r, u, x, y, w, h in six), "every figure has its own place"
    canvas = page.locator("canvas[data-cam3=place]")
    canvas.scroll_into_view_if_needed()
    small, big = page.locator("canvas[data-six]").bounding_box(), canvas.bounding_box()
    assert big["x"] < small["x"] < big["x"] + 20 and 0 < big["y"] + big["height"] - small["y"] - small["height"] < 20 and small["width"] < .3 * big["width"], "a small map in the corner"
    frame = page.locator(".vb.eye>.cv").bounding_box()
    page.click("[data-a=eyeTab][data-t='']")
    picture = page.locator(".edt .zs").bounding_box()
    page.click("[data-a=eyeTab][data-t=cam]")
    assert all(abs(frame[k] - picture[k]) < 2 for k in frame), "both tabs have the same frame"
    knobs = page.locator(".vb.eye>.knobs")
    panel = knobs.bounding_box()
    assert big["x"] + big["width"] <= panel["x"] and panel["x"] + panel["width"] < frame["x"] + frame["width"] and frame["y"] < panel["y"] < frame["y"] + 20, "the controls float over the empty side"
    assert [knobs.locator(q).count() for q in (".lens", "[data-cnet]", "#posein", "[data-a=stageHome]")] == [1, 0, 1, 1]
    page.evaluate("(p => Object.assign(p, {say: 'waves', j: jointsOf(p).map(q => [...q])}))(C.eye.stage.who['@me']); charPage()")
    at = lambda q: knobs.locator(q).bounding_box()
    keys = [at(f"[data-a={a}]") for a in ("lookBack", "lookSet", "stageHome")]
    assert len({k["y"] for k in keys}) == 1 and max(k["width"] for k in keys) - min(k["width"] for k in keys) < 1, "three words in one row"
    assert knobs.locator("[data-a=lookSet]").is_disabled() and not knobs.locator("[data-a=stageAim]").count()
    rows = [at(q) for q in (".lens", "[data-a=lookBack]", ".trn>.row", "#posein", "[data-a=poseAgain]", "small")]
    assert all(a["y"] + a["height"] <= b["y"] for a, b in zip(rows, rows[1:])), "from the lens down to the hint"
    assert abs(rows[3]["width"] - rows[0]["width"]) < 1 and at(".pose .eq>button:first-child")["y"] == rows[4]["y"]
    assert abs(rows[2]["x"] + rows[2]["width"] / 2 - rows[0]["x"] - rows[0]["width"] / 2) < 1
    page.evaluate("(p => {delete p.say; delete p.j})(C.eye.stage.who['@me']); charPage()")
    b = canvas.bounding_box()
    pull(page, (b["x"] + 20, b["y"] + 60), (b["x"] + 80, b["y"] + 60))
    assert page.evaluate("[!!C.eye.look, C.eye.stage.sel]") == [True, "@me"]
    page.click("#dlg [data-a=lookBack]")
    page.click("[data-a=sheetC]")
    assert page.evaluate("document.querySelector('.edt').scrollTop") == 0, "the progress is seen"
    page.wait_for_function("C.made?.eye && !C.busy")
    job = comfy.jobs[-1]
    assert "Six full-body views" in job["picture"]["inputs"]["prompt"] and "/camera/pose-" in str(job)
    page.evaluate("C.cm = 100; C.eye.on = 1")
    assert "opaque leggings" in page.evaluate("sameTall(C.eye) && dollAsk(C, C.pics, 2)"), "a pose never uncovers a child"


def test_a_turntable_is_a_place_of_the_camera(studio, comfy):
    page = posing_page(studio)
    page.evaluate("newView('Mara')")
    turn, tab = page.locator("[data-cturn]"), page.locator("[data-a=eyeTab][data-t=cam]")
    assert turn.input_value() == "body" and page.input_value("[data-ck=vn]") == "All angles" and page.locator(".mkr [data-cturn] + label:has([data-creal])").count(), "above Lifelike"
    assert turn.locator("option").all_inner_texts() == ["Single", "Turntable", "Grid"]
    tab.click()
    page.evaluate("C.eye.stage.who['@me'].ps = 'run'")
    seen = {}
    for name, kind, many in (("Face close-ups", "face", 8), ("All angles", "body", 6)):
        page.click(f'.edt .chips [data-n="{name}"]')
        assert turn.input_value() == kind and tab.is_visible() and page.locator("canvas[data-six]").count() and page.locator("[data-pm]").is_visible()
        assert page.evaluate("[C.tab, C.multi, turnOf(C), dollsOf(C, 1344, 768).length, C.eye.stage.who['@me'].ps]") == ["cam", kind, kind, many, "run"], "only the camera moves"
        seen[kind] = page.evaluate("[C.eye.cam.lens, C.eye.cam.dist]")
    assert seen["face"][0] > seen["body"][0] and seen["face"][1] < seen["body"][1]
    # the select does the same, and one picture keeps the camera
    eye = lambda: page.evaluate("[C.eye.cam.lens, C.eye.cam.dist]")
    turn.select_option(label="Grid")
    assert eye() == seen["face"] and page.input_value("[data-ck=vn]") == "Face close-ups" and page.evaluate("C.eye.stage.who['@me'].ps") == "run"
    turn.select_option(label="Single")
    assert eye() == seen["face"] and page.input_value("[data-ck=vn]") == "The face"
    assert not page.evaluate("C.multi || turnOf(C)") and not page.locator("canvas[data-six]").count()
    turn.select_option(label="Turntable")
    assert eye() == seen["body"] and page.locator("canvas[data-six]").count()
    turn.select_option(label="Grid")
    page.click("[data-a=sheetC]")
    page.wait_for_function("C.made?.eye && !C.busy")
    assert "Eight portraits of the very same person" in str(comfy.jobs)


def test_making_a_view_is_one_column_and_the_asset_has_two(studio):
    page = posing_page(studio)
    page.evaluate("view('Mara')")
    see, facts = page.locator(".asv .vb").bounding_box(), page.locator("[data-as=n]").bounding_box()
    assert page.locator(".vown").bounding_box()["y"] < see["y"], "what the view shows is above its picture"
    assert facts["x"] > see["x"] + see["width"] and facts["y"] < see["y"] + see["height"], "the asset keeps its fields beside the picture"
    page.evaluate("newView('Mara')")
    box = lambda q: page.locator(q).first.bounding_box()
    see, fields, refs, make = (box(q) for q in (".edt .vb", ".cols3>.fields", ".cols3>div:nth-child(2)", ".mkr"))
    assert see["width"] > .9 * box("#dlg")["width"] and fields["y"] == refs["y"] == make["y"] > see["y"] + see["height"]
    assert fields["x"] + fields["width"] < refs["x"] and refs["x"] + refs["width"] < make["x"], "what it shows, what it is made from, how it is made"
    tops = [box(q)["y"] for q in (".mkr [data-pm]", ".mkr [data-mp]", ".mkr label.sd", ".mkr [data-creal]", ".mkr [data-a=sheetC]")]
    assert tops == sorted(tops), "the same order as in a frame"

    # Save is only there when something has changed, at the top right, and nothing moves when it appears
    save = page.locator("[data-a=saveC]")
    assert save.is_hidden()
    was = page.input_value("[data-ck=wear]")
    page.fill("[data-ck=wear]", "Blue pyjamas")
    b, dlg = save.bounding_box(), box("#dlg")
    assert dlg["x"] + dlg["width"] - b["x"] - b["width"] < 24 and b["y"] - dlg["y"] < 24 and box(".edt .vb") == see and page.evaluate("document.activeElement.dataset.ck") == "wear"
    page.fill("[data-ck=wear]", was)
    assert save.is_hidden(), "written back"
    page.click("[data-a=sheetC]")
    page.wait_for_function("C.sheet && !C.busy")
    assert save.is_visible()
    page.evaluate("view('Mara')")
    page.click("[data-a=editA]")
    assert save.is_hidden()
    page.click('#dlg [aria-label="Back"]')
    assert page.evaluate("!C && dlg.open")


def test_a_background_from_another_camera(studio, comfy):
    data, files = placed()
    page, id = studio.open(data, files)
    page.evaluate("newThing('Background', () => dlg.close()); C.pics = [{i: 'backgrounds/flat.png', use: ''}]; charPage()")
    page.fill("[data-ck=n]", "Other side")
    page.click("[data-a=eyeTab][data-t=cam]")
    page.wait_for_function("C.eye?.set && !C.busy && shapes[C.eye.place.room.shape] && pics['backgrounds/flat.png']")
    canvas = page.locator("canvas[data-cam3=place]")
    assert not page.locator("#dlg [data-net], #dlg .stg").count(), "only the camera"
    was = page.evaluate("C.eye.cam.yaw")
    b = canvas.bounding_box()
    pull(page, (b["x"] + 300, b["y"] + 150), (b["x"] + 200, b["y"] + 150))
    assert page.evaluate("[C.eye.cam.yaw, !!C.eye.look, eyeMoved(C)]") == [was, True, False], "looking around moves nothing"
    page.click("#dlg [data-a=lookSet]")
    page.click('#dlg [data-a=lens][data-l="50"]')
    assert page.evaluate("[C.eye.cam.lens, eyeMoved(C), !!U.look]") == [50, True, False]
    page.click("[data-a=saveC]")
    page.locator("#cerr", has_text="The camera was moved").wait_for()

    # only the camera is new: one step, from the view with holes and the picture
    count = len(comfy.jobs)
    page.click("[data-a=sheetC]")
    page.wait_for_function("C.sheet && !C.busy")
    assert len(comfy.jobs) == count + 1 and "/camera/view-" in str(comfy.jobs[-1]) and "backgrounds/flat.png" in str(comfy.jobs[-1])
    made = page.evaluate("C.made")
    assert made["eye"]["i"] == "backgrounds/flat.png" and made["eye"]["cam"]["lens"] == 50

    # with words too, the model then changes that picture
    page.fill("[data-ck=wear]", "Blue evening")
    page.click("[data-a=sheetC]")
    page.wait_for_function("C.made.wear == 'Blue evening' && !C.busy")
    assert len(comfy.jobs) == count + 3 and "Blue evening" in str(comfy.jobs[-1]) and "/camera/room" in str(comfy.jobs[-1])
    page.click("[data-a=saveC]")
    page.wait_for_function("ast('Other side')?.made?.eye")
    assert saved(page)["assets"][-1]["made"]["eye"]["cam"]["lens"] == 50

    # a view of a background only needs a camera
    page.evaluate("newView('Flat')")
    page.evaluate("C.vn = C.say = ''; charPage()")
    page.click("[data-a=eyeTab][data-t=cam]")
    page.wait_for_function("C.eye?.set && !C.busy")
    page.evaluate("C.eye.cam.yaw += 30; charPage()")
    page.click("[data-a=sheetC]")
    page.wait_for_function("C.sheet && !C.busy && C.vn")
    page.click("[data-a=saveC]")
    page.wait_for_function("ast('Flat').vs?.length == 1")


def test_a_long_status_stays_inside_the_card(studio):
    page, _ = studio.open(three(), FILES)
    page.locator(".slate .dot").first.evaluate("e => {e.textContent = 'Finishing the place from this camera'}")
    slate, dot, time = (page.locator(q).first.bounding_box() for q in (".slate", ".slate .dot", ".slate .num"))
    assert dot["x"] + dot["width"] <= time["x"] and time["x"] + time["width"] <= slate["x"] + slate["width"]


def test_the_camera_line_is_in_the_middle_column(studio):
    page, _ = studio.open(three(), FILES)
    card(page, 3).click()
    order = page.locator(".sheetb.fr > div:nth-child(2) > div").evaluate_all("L => L.slice(0, 3).map(d => d.innerText.split('\\n')[0])")
    assert order == ["Draw on this frame", "Camera", "Characters"] and not page.locator(".gf .camr, .bigf .tile").count()
    assert "Not rendered" not in page.locator(".bigf .ct").inner_text()


def test_the_place_from_a_camera_can_be_painted_again(studio, comfy):
    data, files = placed()
    page, _ = studio.open(data, {**files, "backgrounds/flat.png": made.png(size=(1344, 768))})
    in_place(page)
    page.evaluate("fi(1).cam = {...staged(fi(1)).room.cam}; draw()")
    assert not page.locator("[data-a=plateAgain]").count(), "the picture of the place is used as it is"
    page.evaluate("fi(1).cam.yaw += 20; camDone(fi(1))")
    page.click("[data-a=plateAgain]")
    page.wait_for_function("fi(1).stage.plate && !jobs.length")
    assert page.locator(".cv1 [data-a=plateAgain]").count() == 1 and "will be invented" not in page.locator("#insp").inner_text()
    page.set_viewport_size({"width": 1400, "height": 700})
    reach = """() => {const c = document.querySelector('.colm'), b = document.querySelector('#gg'), o = []; for (const y of [0, 9999]) {c.scrollTop = y; const r = b.getBoundingClientRect(), k = c.getBoundingClientRect();
        o.push(r.top >= k.top && r.bottom <= k.bottom && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))} return [c.scrollHeight > c.clientHeight, ...o]}"""
    assert page.evaluate(reach) == [True] * 3, "Generate picture is in reach without scrolling"
    first, sig = page.evaluate("[fi(1).stage.plate, picSig(fi(1))]")
    assert "r" not in first
    page.click("[data-a=plateAgain]")
    page.locator("#note", has_text="The place was painted again").wait_for()
    second = page.evaluate("fi(1).stage.plate")
    assert second["k"] == first["k"] and second["i"] != first["i"] and second["r"] > 0
    assert page.evaluate("picSig(fi(1))") != sig, "the picture of the frame is out of date"
    page.click("[data-a=undel]")
    assert page.evaluate("[fi(1).stage.plate, picSig(fi(1))]") == [first, sig]


def test_another_frame_as_a_reference(studio, comfy):
    data = three()
    data["film"]["pm"] = "pimage"
    page, _ = studio.open(data, FILES)
    card(page, 2).click()
    before = page.evaluate("picSig(fi(2))")
    page.click('[data-a=pick][data-k="aFrame"]')
    assert page.locator(".pk [data-a=like]").evaluate_all("L => L.map(b => b.dataset.id)") == ["1", "3"], "not itself"
    page.click('.pk [data-a=like][data-id="1"]')
    assert page.evaluate("[fi(2).like, picSig(fi(2)) != %s]" % repr(before).replace("None", "null")) == [[1], True]
    page.fill('[data-how="frame:1"]', "only the light")
    text, images = page.evaluate("(() => {const r = picText(fi(2)); return [r.text, r.im.map(x => x.i)]})()")
    assert "samples in <image" in text and "only the light" in text and images[-1] == "@paint:frames/a.png", "H3 would copy the whole frame"
    page.evaluate("film.pm = 'klein'")
    text, images = page.evaluate("(() => {const r = picText(fi(2)); return [r.text, r.im.map(x => x.i)]})()")
    assert "is another frame of the same film" in text and "only the light" in text and images[-1] == "frames/a.png"
    page.evaluate("film.pm = 'pimage'")
    assert "frames/a.png" not in page.evaluate("JSON.stringify(fi(1).like || [])")

    # deleted and brought back, the reference follows
    page.evaluate("pk = {lv: 'frame', id: 1}; draw()")
    page.click("[data-a=del]")
    assert page.evaluate("fi(2).like ?? 0") == 0
    page.click("[data-a=undel]")
    assert page.evaluate("fi(2).like") == [1]
    page.evaluate("pk = {lv: 'frame', id: 2}; open = true; draw()")
    page.click('.sec.cl .x[data-a=like]')
    assert page.evaluate("[fi(2).like ?? 0, fi(2).how ?? 0, picSig(fi(2)) == %s]" % repr(before)) == [0, 0, True]


def test_every_way_to_paint_gets_the_other_frame(studio):
    data, files = placed()
    data["frames"][0]["like"] = [2]
    data["film"]["pm"] = "pimage"
    page, _ = studio.open(data, files)
    in_place(page)
    assert page.evaluate("""(() => {const f = fi(1), i = fi(2).img, has = r => r.text.includes('the samples in <image') && r.im.some(x => x.i == '@paint:' + i);
        const W = FMT[film.format][1], H = FMT[film.format][2], A = castOf(f, W, H)
        return [has(stageText(f)), has(guidedText(f, A)), has(guidedText(f, A, true)), has(posedText(f, A, W, H))]})()""") == [True] * 4


def test_the_height_belongs_to_the_character(studio):
    data, files = placed()
    data["frames"][1].update(chars=[], sc=1)
    page, _ = studio.open(data, files)
    in_place(page)
    page.click("[data-a=whoOpen]")
    page.click('[data-a=stagePick][data-k="Mara"]')
    page.fill("[data-sth=h]", "182")
    page.press("[data-sth=h]", "Tab")
    assert page.evaluate("[ast('Mara').tall, fi(1).stage.who.Mara.h]") == [1.82, 1.82]
    page.evaluate("pk = {lv: 'frame', id: 2}; draw(); U.tab = 'cam'; draw()")
    page.wait_for_function("fi(2).stage && !jobs.length")
    page.click("[data-a=whoOpen]")
    page.click("[data-a=stagePick][data-k=Mara]")
    assert page.evaluate("fi(2).stage.who.Mara.h") == 1.82, "the next frame knows it"
    page.evaluate("view(ast('Mara').k)")
    assert page.input_value("[data-as=cm]") == "182"
    page.click("[data-a=editA]")
    assert not page.locator(".usd, [data-ck=cm]").count(), "a view has no height of its own"
    page.click("[data-a=backC]")
    page.fill("[data-as=cm]", "160")
    page.click("[data-a=keepS]")
    page.wait_for_function("ast('Mara').tall == 1.6 && !MK && !jobs.length")
    # the frames are a list, and open
    assert page.locator(".usd li b").all_inner_texts() == ["Frame 1", "Frame 2", "Frame 3"] and not page.locator(".usd img").count()
    page.locator(".usd li button").first.click()
    page.wait_for_function("!dlg.open && pk.id == 1")
    page.evaluate("stageAuto(fi(1)); stageAuto(fi(2)); null")
    page.wait_for_function("fi(1).stage.who.Mara.h == 1.6 && fi(2).stage.who.Mara.h == 1.6")
    assert saved(page)["assets"][0]["tall"] == 1.6


def test_a_moved_camera_gets_the_place_first_and_then_everybody_in_one_pass(studio, comfy):
    page, _ = studio.open(*placed())
    in_place(page)
    page.evaluate("(() => {const f = fi(1); f.ask = \"Mara is cooking. The lamp glows.\"; f.cam = {yaw: 0, pitch: 12, dist: 4, lens: 24, ty: 1}; Object.assign(f.stage.who.Mara, {x: 0, z: 0, t: 90, ps: 'kneel'}); camDone(f)})()")
    page.evaluate("A.gen(); null")
    page.wait_for_function("fi(1).img == 'frames/frame-1.png'")
    place, picture = comfy.made("picture")
    assert "/camera/view-" in place["view"]["inputs"]["image"] and place["place"]["inputs"]["image"].endswith("backgrounds/flat.png")
    assert "nobody is in it" in comfy.inside(place)["picture.text"]["inputs"]["prompt"]
    knobs = picture["picture"]["inputs"]
    assert picture["image1"]["inputs"]["image"].endswith("camera/room.png") and knobs["drawn_pose"] and not {"poses", "place"} & set(knobs), "no ControlNet is there"
    assert "A photo of the real place in <image1>" in knobs["prompt"]
    assert "/camera/one-" in picture["image2"]["inputs"]["image"] and picture["image2"]["inputs"]["image"].endswith("-1.png"), "one person seen once, from the side the camera sees"
    assert "Mara is cooking." in knobs["prompt"] and "exactly one person" in knobs["prompt"] and "/camera/poses-" in str(picture)
    assert any(picture[f"image{n}"]["inputs"]["image"].endswith("props/lamp.png") for n in (3, 4)), "a thing that the sentence names"
    built = comfy.inside(picture)
    assert built["picture.face_from"]["inputs"]["image"] == ["picture.decode", 0] and built["picture.face_ask"]["inputs"]["images.image1"] == ["picture.face_from", 0]
    assert page.evaluate("!isOld(fi(1)) && !!staged(fi(1))"), "the picture does not change the stage it was made on"
    page.evaluate("film.seed = 5; A.gen(); null")
    page.wait_for_function("fi(1).vers.length == 3 || fi(1).vers.length == 2 && fi(1).img != 'frames/frame-1.png'")
    assert len(comfy.made("picture")) == 3, "the finished place is used again"


def test_from_the_camera_of_the_place_itself_one_step_is_enough(studio, comfy):
    page, _ = studio.open(*placed())
    page.evaluate("film.format = '1.85:1'")
    card(page, 1).click()
    page.evaluate("A.gen(); null")
    page.wait_for_function("fi(1).img == 'frames/frame-1.png'")
    assert len(comfy.made("picture")) == 1 and page.evaluate("!!staged(fi(1))"), "without opening the Camera tab"


def test_who_does_what(studio):
    page, _ = studio.open(*placed())
    does = lambda ask, *names: page.evaluate("([a, n]) => n.map(deeds(a, n))", [ask, list(names)])
    assert does("MARA cooks dinner and Ben is playing. Only one of each.", "Mara", "Ben") == ["MARA cooks dinner.", "Ben is playing."]
    assert does("Mara hugs Ben. It rains.", "Mara", "Ben") == ["Mara hugs Ben. It rains."] * 2
    assert does("Mara sits. Ben runs.", "Mara", "Ben") == ["Mara sits.", "Ben runs."]


def test_a_pose_keeps_the_length_of_the_bones(studio):
    page, _ = studio.open(*placed())
    bad = page.evaluate("""() => {const B = [[2, 3], [3, 4], [5, 6], [6, 7], [8, 9], [9, 10], [11, 12], [12, 13]], L = J => B.map(([a, b]) => V3.len(V3.sub(J[a], J[b]))), bad = [];
        for (const [k, [, , J]] of Object.entries(POSES)) for (const [i] of GRIPS.slice(1)) for (const T of [[.3, 1.2, .4], [-.5, .1, -.3]]) {
            const o = moveJoint(J, i, T), a = L(J); if (o.flat().some(v => !isFinite(v)) || L(o).some((v, n) => Math.abs(v - a[n]) > .03)) bad.push([k, i])} return bad}""")
    assert bad == []
    words = page.evaluate("Object.fromEntries(Object.entries(POSES).map(([k, p]) => [k, poseWords(p[2]).split(/[ ,]/)[0]]))")
    assert words == {"stand": "stands", "walk": "stands", "run": "stands", "work": "stands", "reach": "stands", "hold": "stands", "point": "stands", "cheer": "stands",
                     "bend": "bends", "crouch": "crouches", "kneel": "kneels", "sit": "sits", "floor": "sits", "lie": "lies"}
    same = page.evaluate("ownJoints(POSES.work[2].map(([x, y, z]) => [z + 2, y, -x + 1]))")
    assert same[7] == pytest.approx([.1, 1.05, .42], abs=.03), "a pose from a picture is turned to the person's own front"


def test_grey_figures_are_the_people_of_the_film(studio):
    data = three()
    figure = [[0, 1.6, 0]] * 13 + [[0, 0, 0]]
    data["assets"] += [{"t": "Character", "n": "Ada", "i": "characters/ada.png", "look": "4 year old girl"}]
    data["film"]["refs"] = ["Mara", "Ada"]
    data["frames"][0].update(chars=[], figs=[{"n": "Mother", "j": figure}, {"n": "Child", "j": figure}])
    page, _ = studio.open(data, {**FILES, "characters/ada.png": made.png()})
    assert page.evaluate("figList(fi(1)).map(x => x.n)") == ["Mara", "Ada"]
    text = page.evaluate("blockText(fi(1), '<image1>')")
    assert "Mother" not in text and "exactly 2 people" in text and "window" not in text
    tall = "t => tallOf({t: 'Character', look: t})"
    assert [page.evaluate(tall, t) for t in ("mom of a 2 year old, 170cm tall", "mother of a 2 year old", "4 year old toddler", "a small boy", "1.82 m")] == [1.7, 1.7, 1.03, 1.2, 1.82]


def test_small_faces_of_a_frame_are_painted_again(studio, comfy):
    data = three()
    data["assets"] += [{"t": "Character", "n": "Ada", "i": "characters/ada.png", "look": "4 year old girl", "vs": [{"i": "characters/ada-face.png", "n": "Face close-ups", "multi": "face"}]}]
    data["frames"][0].update(chars=["Mara", "Ada"], ask="They wait")
    page, id = studio.open(data, {**FILES, "characters/ada.png": made.png(), "characters/ada-face.png": made.png()})
    page.evaluate("makePic(fi(1))")
    page.wait_for_function("!jobs.length")
    sent = comfy.made("picture")[-1]
    built = comfy.inside(sent)
    faces = {n["inputs"]["name"]: sent[built[k.replace("image1", "text")]["inputs"]["images.image_2"][0]]["inputs"]["image"] for k, n in built.items() if n["class_type"] == "AnyStudioHead"}
    assert set(faces) == {"Mara", "Ada"} and faces["Ada"] == f"storyboard/{id}/characters/ada-face.png", "the close-ups show the face best"
    assert "- Ada (small girl)" in built["picture.face_ask"]["inputs"]["prompt"]

    card(page, 1).click()
    page.uncheck("[data-faces]")
    page.evaluate("makePic(fi(1))")
    page.wait_for_function("!jobs.length")
    assert "faces" not in comfy.made("picture")[-1]["picture"]["inputs"] and saved(page)["film"]["noFaces"]
    page.check("[data-faces]")
    assert page.evaluate("picFaces(fi(1)).length") == 2


def test_zoom_into_the_picture_of_a_frame(studio, comfy):
    data = three()
    data["frames"][0].update(img="frames/a.png", vers=["frames/a.png", "frames/b.png"], v=0)
    page, _ = studio.open(data, {**FILES, "frames/a.png": made.png(), "frames/b.png": made.png()})
    card(page, 1).click()
    page.click("[data-a=zoomF]")
    percent = lambda: int(page.locator("#dlg [data-z=one]").inner_text().strip("%"))
    page.wait_for_function("dlg.querySelector('.zs img').style.visibility == 'visible'")
    fit = percent()
    b = page.locator("#dlg .zs").bounding_box()
    page.mouse.move(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2)
    page.mouse.wheel(0, -300)
    page.wait_for_function("n => parseInt($('#dlg [data-z=one]').textContent) > n", arg=fit)
    page.click('#dlg [data-z="in"]')
    near = percent()
    assert not page.locator("#zfu").is_visible(), "the version in use has nothing to choose"
    page.click('[data-a=zoomV][data-n="1"]')
    page.wait_for_function("dlg.querySelector('.zs img').complete")
    assert percent() == near, "the zoom stays, to compare"
    assert page.evaluate("frames[0].img") == "frames/a.png", "looking changes nothing"
    page.click("[data-a=zoomUse]")
    page.wait_for_function("!dlg.open")
    assert saved(page)["frames"][0]["img"] == "frames/b.png"


def test_folders_and_files_in_the_assets_window(studio, tmp_path):
    (tmp_path / "lamp.png").write_bytes(made.png())
    page, id = studio.open(three(), FILES)
    page.click("#tb [data-a=assets]")
    page.click("[data-a=goL][data-c=Prop]")
    page.fill("#fnm", "Lights")
    page.click("[data-a=newdir]")
    page.click("[data-a=newref]")
    page.locator("#rerr", has_text="Choose a file first").wait_for()
    page.set_input_files("#rfile", str(tmp_path / "lamp.png"))
    page.fill("#rn", "Brass lamp")
    page.click("[data-a=newref]")
    page.click("[data-a=view][data-k='Brass lamp']")
    page.evaluate("addView('props/lights/brass-lamp.png', '')")
    page.click("[data-a=editA]")
    page.fill("[data-ck=vn]", "From above")
    page.click("[data-a=saveC]")
    page.locator("#mv").select_option(label="Backgrounds / Old room")
    page.wait_for_function("assets.at(-1).cat == 'Background'")
    lamp = saved(page)["assets"][-1]
    assert lamp["i"] == "backgrounds/old-room/brass-lamp.png" and lamp["vs"][0]["n"] == "From above"
    assert os.path.isfile(os.path.join(INPUT, "storyboard", id, lamp["i"]))


def test_adding_and_removing_a_reference(studio):
    page, _ = studio.open(three(), FILES)
    card(page, 3).click()
    page.evaluate("addref({c: 'Character'})")
    page.click("#dlg [data-a=goL][data-d=Mara]")
    page.click("#dlg [data-a=attach][data-k=Mara]")
    page.wait_for_function("refs('frame', 3).some(a => a.n == 'Mara')")
    page.evaluate("A.unref({k: 'Mara'})")
    assert page.evaluate("refs('frame', 3).length") == 0


# ---------- pictures, clips and the film

def test_a_new_picture_brings_its_own_3d_scene(studio, comfy):
    data = three()
    data["frames"][0]["ask"] = "Mara stands by the window."
    page, id = studio.open(data, FILES)
    card(page, 1).click()
    page.evaluate("A.gen()")
    toast(page, "3D scene and camera updated")
    f = page.evaluate("fi(1)")
    assert f["img"] == "frames/frame-1.png" and f["vers"] == ["frames/a.png", "frames/frame-1.png"]
    assert [b[0] for b in f["geo"]["blocks"]] == ["window", "furniture"] and f["figs"][0]["n"] == "Mara"
    assert abs(f["cam"]["dist"] - 3) < .2 and page.evaluate("!isOld(fi(1))")
    # painted over the blocks: the first picture sent is the blocked view
    page.evaluate("A.gen(); null")
    page.wait_for_function("fi(1).vers.length == 3")
    sent = comfy.made("picture")[-1]
    assert "/camera/blocks-" in sent["image1"]["inputs"]["image"] and "Paint over <image1>" in sent["picture"]["inputs"]["prompt"]


def test_moving_the_camera_marks_the_picture_as_out_of_date(studio):
    page, _ = studio.open(three(), FILES)
    card(page, 1).click()
    page.evaluate("U.tab = 'cam'; draw()")
    page.locator('#insp [data-a=lens][data-l="85"]').click()
    assert page.evaluate("[fi(1).cam.lens, isOld(fi(1))]") == [85, True]


def test_run_makes_the_film_and_a_second_run_only_what_changed(studio, comfy):
    page, id = studio.open(three(), FILES)
    page.click("#runb")
    toast(page, "Draft film ready, 9 seconds")
    assert len(comfy.made("clip")) == 2 and comfy.made("picture") == []
    folder = os.path.join(OUTPUT, "storyboard", id)
    films = lambda: [f for f in os.listdir(folder) if re.fullmatch(rf"{id}-\d{{8}}-\d{{6}}\.mp4", f)]
    assert len(films()) == 1 and page.locator("#watch").is_enabled()
    # the speed only joins the film again
    page.evaluate("p => { scenes[0].speed = p; draw() }", RISING)
    page.wait_for_timeout(1100)  # films are named by the second
    page.click("#runb")
    page.wait_for_function("film.last.key == filmKey() && !running")
    assert len(comfy.made("clip")) == 2 and len(films()) == 2
    # other words make one clip again
    page.evaluate("fi(3).script = 'The window.'; draw()")
    page.wait_for_timeout(1100)
    page.click("#runb")
    page.wait_for_function("film.last.key == filmKey() && !running")
    assert len(comfy.made("clip")) == 3 and "The window." in comfy.made("clip")[-1]["clip"]["inputs"]["prompt"]
    assert saved(page)["film"]["last"]["filename"] in films()


def test_a_preview_and_going_on_from_its_last_picture(studio, comfy):
    data = made.film([made.frame(1, img="frames/a.png", dur=1, script="Mara listens.")])
    page, _ = studio.open(data, FILES)
    card(page, 1).click()
    page.click("[data-a=preview]")
    page.wait_for_function("pvFile(fi(1))")
    page.locator("#insp video").first.wait_for()
    page.locator("#insp [data-a=goOn]").first.click()
    page.wait_for_function("fi(1).next?.L.length == 1")
    assert "Restore <image1>" in comfy.made("picture")[0]["picture"]["inputs"]["prompt"]
    page.locator("[data-a=nextOk]").first.click()
    page.wait_for_function("frames.length == 2")
    toast(page, "goes on from frame 1 without a cut")
    assert page.evaluate("[clips().length, fi(1).end.i == fi(2).img, T(fi(1)).text]") == [1, True, "Continues without a cut"]


def test_a_failed_job_is_explained_and_can_be_repeated(studio, comfy):
    page, _ = studio.open(made.film([made.frame(1, img="frames/a.png", dur=1)]), FILES)
    comfy.fail = "Out of memory\nat line 12"
    page.click("#runb")
    toast(page, "The clip could not be made. Out of memory")
    assert "line 12" not in page.locator("#note").inner_text() and page.evaluate("[jobs.length, running]") == [0, None]
    page.click("#runb")
    toast(page, "film ready")


def test_stop_empties_the_queue(studio, comfy):
    comfy.hold = True
    page, _ = studio.open(three(), FILES)
    page.click("#runb")
    page.wait_for_function("jobs.length == 2 && jobs.every(j => j.id)")
    page.evaluate("A.stop()")
    page.wait_for_function("!jobs.length && !running")
    page.wait_for_timeout(200)
    assert comfy.waiting == [] and len(comfy.stopped) == 2


def test_a_job_goes_on_after_the_page_is_opened_again(studio, comfy):
    comfy.hold = True
    page, _ = studio.open(made.film([made.frame(1, img="frames/a.png", dur=1)]), FILES)
    page.click("#runb")
    page.wait_for_function("jobs.length == 1 && jobs[0].id")
    saved(page)
    page.reload()
    page.wait_for_function("jobs.length == 1")
    comfy.hold = False
    comfy.run(comfy.waiting.pop(), comfy.jobs[0])
    toast(page, "film ready")
    assert len(comfy.made("clip")) == 1


def test_playing_the_storyboard(studio):
    page, _ = studio.open(three(), FILES)
    page.click("#tb [data-a=play]")
    page.locator("#play .segs button").nth(2).click()
    page.wait_for_function("pt >= 6")
    page.click("#play [data-a=endplay]")
    assert not page.evaluate("pl.open")


def test_assets_window_lists_what_the_film_has(studio):
    page, _ = studio.open(three(), FILES)
    page.click("#tb [data-a=assets]")
    page.locator("#dlg", has_text="Mara").wait_for()


@pytest.mark.parametrize("lv, id", [("film", None), ("scene", 1), ("frame", 1), ("frame", 3)])
@pytest.mark.parametrize("width", [1400, 700])
def test_every_page_of_the_drawer_opens(studio, lv, id, width):
    data = three()
    data["scenes"][0]["plan"] = TOP_VIEW
    page, _ = studio.open(data, {**FILES, "maps/top.png": made.png()}, width=width)
    page.evaluate("([lv, id]) => { pk = {lv, id}; open = true; draw() }", [lv, id])
    for role in ("art", "photo", "sound", "director"):
        page.locator(f"#insp [data-role={role}]").click()
        assert page.locator("#insp textarea").count()
    if lv == "frame":
        page.click("#insp [data-a=clipT]")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "nothing sticks out at the side"


# ---------- inside ComfyUI

def test_the_button_and_the_app_view_inside_comfyui(studio, new_film):
    id = new_film(three(), FILES)
    page = studio.page("/")
    page.wait_for_function("comfy.extension")
    page.evaluate("""id => { const n = {comfyClass: 'AnyStudio', widgets: [{name: 'project', value: id}], addDOMWidget(a, b, e) { document.body.append(e) }}; comfy.extension.nodeCreated(n); comfy.graph.nodes.push(n) }""", id)
    app = page.frame_locator("iframe[title=AnyStudio]")
    app.locator("#fname", has_text="Test film").wait_for()
    box = page.locator("dialog").bounding_box()
    assert (box["x"], round(box["y"]), box["width"]) == (0, 40, 1400), "it fills the App view"
    app.locator("[data-a=goBig]").click()
    page.locator("dialog:modal").wait_for()
    app.locator("[data-a=unbig]").click()
    page.locator("dialog:not(:modal)[open]").wait_for()
    other = new_film(three(), FILES, "Second")
    app.locator("#fname").click()
    app.locator(f'[data-a=openFilm][data-id="{other}"]').click()
    page.wait_for_function("id => comfy.graph.nodes[0].widgets[0].value == id", arg=other)


def test_without_a_controlnet_the_model_gets_the_place_and_the_drawn_poses(studio, comfy):
    page, _ = studio.open(*placed())
    in_place(page)
    page.evaluate("(() => {const f = fi(1), w = f.stage.who; film.pm = 'pimage'; f.ask = 'Mara is cooking.'; f.cam = {yaw: 0, pitch: 12, dist: 4, lens: 24, ty: 1}; Object.assign(w.Mara, {x: 0, z: 0, t: 0, ps: 'stand'}); w.Lamp = {x: 1, y: 0, z: 0, t: 0, h: .6}; cuts['props/lamp.png'] = [Object.assign(document.createElement('canvas'), {width: 40, height: 80})]; camDone(f)})()")
    page.evaluate("A.gen(); null")
    page.wait_for_function("fi(1).img == 'frames/frame-1.png'")
    g = comfy.made("picture")[-1]
    knobs = g["picture"]["inputs"]
    assert knobs["model"] == "pimage" and knobs["drawn_pose"] and not {"poses", "spots", "place"} & set(knobs)
    assert g["image1"]["inputs"]["image"].endswith("camera/room.png") and "/camera/map-" in str(g) and "There is Lamp" in knobs["prompt"]
    assert "exactly one person" in knobs["prompt"] and "is the map of this photo" in knobs["prompt"]
    assert page.evaluate("picAsk(fi(1)).startsWith('A photo of the real place in <image1>')"), "the app shows what is sent"
    cast = lambda: page.evaluate("(() => {const c = castOf(fi(1)); return [c.P, c.big, c.small].map(L => L.map(q => q.a.n))})()")
    page.evaluate("fi(1).stage.who.Lamp.h = .03; null")
    assert cast() == [["Mara"], [], ["Lamp"]], "too small to survive being painted"


def test_looking_around_leaves_the_camera_where_it_is(studio):
    page, _ = studio.open(*placed())
    in_place(page)
    page.evaluate("(() => {const f = fi(1); f.cam = {yaw: 0, pitch: 12, dist: 4, lens: 24, ty: 1}; Object.assign(f.stage.who.Mara, {x: 0, z: 0, t: 0, ps: 'stand'}); f.stage.sel = ''; camDone(f)})()")
    b = page.locator(".cv canvas").bounding_box()
    at = lambda x, y: (b["x"] + b["width"] * x, b["y"] + b["height"] * y)
    cam, sig, look = page.evaluate("({...fi(1).cam})"), page.evaluate("picSig(fi(1))"), "document.querySelector('.cv canvas').toDataURL()"
    before = page.evaluate(look)
    pull(page, at(.1, .2), at(.3, .2))
    page.mouse.wheel(0, 200)
    page.wait_for_function("U.look.dist > 4")
    page.wait_for_timeout(450)  # the wheel draws the page once more when it rests
    assert page.evaluate("fi(1).cam") == cam and page.evaluate("picSig(fi(1))") == sig and page.evaluate(look) != before
    assert page.evaluate("U.look.yaw") != 0

    # somebody is moved in this view, and the camera still stays
    x, y = page.evaluate("(() => {const q = spots(seen(fi(1)), 1000, 1000 / AR()).find(q => q.a.n == 'Mara'); return [(q.x + q.w / 2) / 1000, (q.y + q.h / 2) * AR() / 1000]})()")
    b = page.locator(".cv canvas").bounding_box()
    pull(page, at(x, y), at(x + .1, y))
    mara = page.evaluate("fi(1).stage.who.Mara")
    assert abs(mara["x"]) + abs(mara["z"]) > .2 and page.evaluate("fi(1).cam") == cam
    page.click("[data-a=stageAim]")
    assert page.evaluate("[U.look.tx, fi(1).cam.tx ?? null]") == [mara["x"], None]
    page.click("[data-a=lookBack]")
    assert page.evaluate("U.look") is None and page.locator("[data-a=lookSet]").is_disabled()

    b = page.locator(".cv canvas").bounding_box()
    pull(page, at(.1, .2), at(.3, .2))
    view = page.evaluate("U.look")
    page.click("[data-a=lookSet]")
    assert page.evaluate("fi(1).cam") == view != cam and page.evaluate("U.look") is None
    pull(page, at(.1, .2), at(.3, .2))
    page.click("[data-a=lookBack]")
    assert page.evaluate("U.look") is None and page.evaluate("fi(1).cam") == view


def test_the_controlnet_tick_shows_what_h3_gets(studio, pack):
    page, _ = studio.open(*placed())
    in_place(page)
    page.evaluate("""(() => {const f = fi(1); f.cam = {yaw: 0, pitch: 4, dist: 4, lens: 24, ty: 1}; Object.assign(f.stage.who.Mara, {x: 0, y: 0, z: .5, t: 30, h: 1.7, ps: 'stand'}); hiddenBy = () => new Set(); camDone(f)})()""")
    assert [t.strip() for t in page.locator(".ct [role=tab]").all_inner_texts()] == ["Picture", "Camera"]
    seen = "document.querySelector('.cv canvas').toDataURL()"
    plain = page.evaluate(seen)
    page.check("[data-net]")
    lines = page.evaluate(seen)
    assert lines != plain and page.locator("[data-bare]").count() == 1, "a tick beside Texture"
    w, h, alone = page.evaluate("(() => {const v = document.createElement('canvas'); drawNet(v, fi(1), true); return [v.width, v.height, [...v.getContext('2d').getImageData(0, 0, v.width, v.height).data].filter((_, i) => i % 4 < 3)]})()")
    people = page.evaluate("([W, H]) => JSON.stringify(skeletonOf(fi(1), castOf(fi(1), W, H).P, W, H))", [w, h])
    sent, shown = pack.skeleton.film(people, w, h)[-1] * 255, np.array(alone, dtype=float).reshape(h, w, 3)
    assert sent.max() > 200 and (np.abs(sent - shown).max(axis=2) > 90).sum() < .25 * (sent.max(axis=2) > 0).sum(), "the same lines, but for soft edges"
    page.uncheck("[data-net]")
    assert page.evaluate(seen) != lines


def test_h3_follows_the_joints_of_everybody_when_its_controlnet_is_there(studio, comfy):
    data, files = placed()
    data["assets"].append({"t": "Character", "n": "Ada", "i": "characters/mara/sheet.png", "look": "4 year old girl, 100 cm tall"})
    data["film"]["refs"].append("Ada")
    page, _ = studio.open(data, files)
    in_place(page)
    page.evaluate("""(() => {const f = fi(1), w = f.stage.who; film.pm = 'pimage'; PM.find(m => m.id == 'pimage').posed = true; f.ask = 'Mara is cooking.'; f.cam = {yaw: 0, pitch: 4, dist: 4, lens: 24, ty: 1};
        Object.assign(w.Mara, {x: 0, y: 0, z: .5, t: 0, h: 1.7, ps: 'stand'}); w.Ada = {...w.Mara, x: .9, t: 180, h: 1}; window.behind = hiddenBy; hiddenBy = () => new Set(); camDone(f)})()""")
    page.evaluate("A.gen(); null")
    page.wait_for_function("fi(1).img == 'frames/frame-1.png'")
    g = comfy.made("picture")[-1]
    knobs, people = g["picture"]["inputs"], json.loads(g["skeleton"]["inputs"]["people"])
    text = comfy.inside(g)["picture.text"]["inputs"]["prompt"]
    assert knobs["poses"] == ["skeleton", 0] and knobs["model"] == "pimage" and comfy.inside(g)["picture.control"]["inputs"]["control_video"] == ["skeleton", 0]
    assert "figure" not in g and "mannequin" not in text, "H3 traced the grey figures"
    assert len(people) == 2 and all(len(p["to"]) == len(p["from"]) == 18 for p in people)
    tall = sorted(max(y for _, y in p["to"]) - min(y for _, y in p["to"]) for p in people)
    assert .5 < tall[0] / tall[1] < .7, "the child keeps her size"
    assert [p["hide"] for p in sorted(people, key=lambda p: p["to"][1][0])] == [[], [0, 14, 15]], "who looks away has no nose or eyes"
    parts = ["subject_definitions:", "summary:", "retention_analysis:", "detailed_description:", "overall_soundscape:", "non_diegetic_music:"]
    assert [text.index(p) for p in parts] == sorted(text.index(p) for p in parts)
    assert "exactly 2 people" in text and "Mara is cooking." in text and "in the centre of the frame" in text and "seen from behind" in text
    assert text.count("<Picture 2>") and text.count("<Picture 3>") and "<Picture 4>" not in text
    assert page.evaluate("picAsk(fi(1)).startsWith('subject_definitions:')"), "the app shows what is sent"
    hidden = page.evaluate("""() => {const f = fi(1), W = 1344, H = 768, see = () => {const L = castOf(f, W, H); return [skeletonOf(f, L.P, W, H).at(-1).hide, posedText(f, L, W, H).text]}, real = castOf(f).P.map(q => [q.a.n, [...behind(f, q, W, H)]]);
        hiddenBy = () => new Set([8, 9, 10, 11, 12, 13]); const o = [...see(), Object.fromEntries(real)]; hiddenBy = () => new Set(); return o}""")
    assert {8, 9, 10, 11, 12, 13} <= set(hidden[0]) and "only the upper body rises above the furniture" in hidden[1] and "half hidden behind furniture" in hidden[1] and "hidden" not in text
    assert hidden[2]["Mara"] == [] and hidden[2]["Ada"], "the surface of the place is in front of Ada"
    small = page.evaluate("""() => {const f = fi(1), w = f.stage.who; cuts['props/lamp.png'] = [Object.assign(document.createElement('canvas'), {width: 40, height: 80})]; const say = p => {w.Lamp = p; const L = castOf(f); return posedText(f, L, 1344, 768).text.split('\\n').find(x => x.startsWith('[Shot 1]'))};
        const hand = toPlace(w.Mara)(jointsOf(w.Mara)[4]); return [say({x: hand[0], y: hand[1], z: hand[2], t: 0, h: .03}), say({x: -1, y: .8, z: .5, t: 0, h: .03}), say({x: -1, y: 0, z: .5, t: 0, h: .8})]}""")
    assert "is at the hand of Mara" in small[0] and "lies about" in small[1] and "really stands about" in small[2]
    assert "is on the floor, in the centre" in text and not [g for g in comfy.jobs if "marked" in g], "what is measured needs no vision model"
    text = page.evaluate("""async () => {const f = fi(1), L = castOf(f, 1344, 768); hiddenBy = (f, q) => new Set(q.a.n == 'Mara' ? [9, 10, 12, 13] : []); await nameSpots(f, L.P, f.stage.plate.i, 1344, 768); return posedText(f, L, 1344, 768).text}""")
    asked = [g for g in comfy.jobs if "marked" in g]
    assert len(asked) == 1 and "/camera/spots-" in asked[0]["marked"]["inputs"]["image"] and asked[0]["frame"]["inputs"]["image"] == g["place"]["inputs"]["image"]
    assert "is between the wall and the table, in the centre" in text and "is on the floor, right" in text and "nowhere" not in text
    moved = page.evaluate("""async () => {const f = fi(1), L = () => castOf(f, 1344, 768); w = f.stage.who; delete w.Lamp; const had = () => posedText(f, L(), 1344, 768).text.includes('between the wall'), o = [had()]; w.Mara.x += .3; o.push(had());
        const real = api; api = async (u, b) => {if (u.includes('/spots/')) throw Error('no vision model'); return real(u, b)}; await nameSpots(f, L().P, 'backgrounds/flat.png', 1344, 768); api = real; return [...o, had(), jobs.length]}""")
    among = page.evaluate("""() => {const f = fi(1), w = f.stage.who, say = (x, z) => {w.Ada.x = x; w.Ada.z = z; w.Mara.x = 0; const P = inOrder(castOf(f, 1344, 768).P); return amongUs(f, P, q => q.a.n, 1344, 768)}; return [say(.6, .5), say(1.4, -.6), say(-1.3, .5)]}""")
    assert "Ada is to the right of Mara, directly beside each other" in among[0] and "The left third of the frame is empty" in among[0]
    assert "Ada is behind and to the right of Mara, about 2 metres away." in among[1] and "Mara is to the right of Ada, about one and a half metres away. The right third" in among[2]
    assert moved == [True, False, False, 0], "a spot is only named for where somebody is now, and a picture is made without it too"
    refused = page.evaluate("""fetch('/anystudio/picture/' + PID, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({prompt: 'a', width: 640, height: 480, seed: 1, model: 'pimage', poses: [{to: [], from: []}]})}).then(async r => [r.status, await r.text()])""")
    assert refused[0] >= 400 and "could not be read" in refused[1]


def test_the_chosen_model_paints_and_the_same_job_is_not_run_again(studio, comfy):
    page, _ = studio.open(*placed())
    in_place(page)
    page.evaluate("PM.forEach(m => m.posed = m.id != 'klein'); film.pm = 'klein'; draw()")
    menu = page.locator("#insp .gpin [data-pm]")
    assert menu.input_value() == "qwen" and menu.locator("option:disabled").evaluate_all("L => L.map(o => o.value)") == ["klein"]
    done = lambda n: page.wait_for_function(f"!jobs.length && fi(1).vers?.length == {n}")

    page.click("#gg")
    done(2)
    assert "ZImageFunControlnet" in [n["class_type"] for n in comfy.inside(comfy.jobs[-1]).values()]
    menu.select_option("pimage")
    page.click("#gg")
    done(3)
    assert "ZImageFunControlnet" not in [n["class_type"] for n in comfy.inside(comfy.jobs[-1]).values()], "one press is enough, and the other model paints"

    n = len(comfy.jobs)
    page.click("#gg")
    page.locator("#note", has_text="gives the same picture again").wait_for()
    assert len(comfy.jobs) == n and page.evaluate("[jobs.length, fi(1).vers.length]") == [0, 3]
    page.click("[data-a=genNew]")
    done(4)
    assert page.evaluate("dollPms(fi(1))") == ["qwen", "pimage"]
    page.evaluate("fi(1).stage.who['Lamp'] = {x: 1, z: 1, t: 0}; fi(1).chars = []; fi(1).skip = ['Mara']; null")
    assert page.evaluate("dollPms(fi(1))") == ["qwen"], "with nobody to pose, P-Image would leave the picture to Qwen, so it is not offered"


def test_one_pass_follows_the_skeletons_and_no_word_tells_a_pose(studio, comfy):
    page, _ = studio.open(*placed())
    in_place(page)
    page.evaluate("""(() => {const f = fi(1), w = f.stage.who; film.pm = 'klein'; PM.find(m => m.id == 'qwen').posed = true; f.ask = 'Mara is cooking.'; f.cam = {yaw: 0, pitch: 4, dist: 4, lens: 24, ty: 1};
        Object.assign(w.Mara, {x: 0, y: 0, z: .5, t: 0, h: 1.7, ps: 'sit'}); hiddenBy = () => new Set(); camDone(f)})()""")
    page.evaluate("A.gen(); null")
    page.wait_for_function("fi(1).img == 'frames/frame-1.png'")
    g = comfy.made("picture")[-1]
    text = g["picture"]["inputs"]["prompt"]
    built = comfy.inside(g)
    assert g["picture"]["inputs"]["model"] == "qwen" and "picture.control" in built and sum(n["class_type"] == "KSampler" for k, n in built.items() if ".face" not in k) == 1
    assert "/camera/poses-" in g["poses"]["inputs"]["image"] and g["image2"]["inputs"]["image"] == g["poses"]["inputs"]["image"] and "/camera/spots-" in g["spots"]["inputs"]["image"]
    assert "exactly one person" in text and "Mara is cooking." in text and "<image2> is the map" in text
    assert not [w for w in ("sit", "facing", "turned", "seen from", "arm", "knee") if f" {w}" in text], "the pose is only in the picture"
    assert page.evaluate("picAsk(fi(1)).startsWith('A photo of a real place')"), "the app shows what is sent"
    spots = """() => {const f = fi(1), W = 1344, H = 768, L = castOf(f, W, H), v = guideSpots(f, L, W, H), S = skeletonOf(f, L.P, W, H)[0], g = v.getContext('2d'), at = ([x, y]) => g.getImageData(Math.round(x), Math.round(y), 1, 1).data[0];
        return [[1, 2, 5, 8, 11].map(i => at(S.to[i])), at([5, 5])]}"""
    assert page.evaluate(spots) == [[255] * 5, 0], "new only where she is"
    front = page.evaluate("""(spots) => {const real = drawMesh; drawMesh = (g, a, c, W, H) => {g.fillRect(0, 0, W, H); return true}; const o = eval(spots)(); drawMesh = real; return o}""", spots)
    assert front == [[0] * 5, 0], "what stands in front of her stays"
    page.evaluate("""(() => {const w = fi(1).stage.who; cuts['props/lamp.png'] = [Object.assign(document.createElement('canvas'), {width: 40, height: 80})]; w.Lamp = {x: 1, y: 0, z: 0, t: 0, h: .6}; camDone(fi(1))})()""")
    page.evaluate("A.gen(); null")
    page.wait_for_function("!jobs.length && fi(1).vers.length > 1")
    g = comfy.made("picture")[-1]
    assert "/camera/map-" in g["image3"]["inputs"]["image"] and g["image2"]["inputs"]["image"].endswith("props/lamp.png") and "There is Lamp" in g["picture"]["inputs"]["prompt"]


def test_places_and_poses_are_worked_out_once(studio, comfy):
    page, _ = studio.open(*placed())
    card(page, 1).click()
    page.click("[data-a=utab][data-t=cam]")
    page.wait_for_function("staged(fi(1)) && !jobs.length")
    page.evaluate("window.wheres = 0; {const real = api; api = (u, b) => {if (/where|spots/.test(u)) wheres++; return real(u, b)}}; null")
    assert page.evaluate("[fi(1).stage.who, wheres]") == [{}, 0], "the view starts empty"
    page.evaluate("A.gen(); null")
    page.wait_for_function("fi(1).img && !jobs.length")
    who = page.evaluate("fi(1).stage.who")
    assert list(who) == ["Mara"] and page.evaluate("wheres") == 1, "the first picture puts her in"
    page.evaluate("fi(1).ask = 'Mara runs away.'; A.gen(); null")
    page.wait_for_function("fi(1).vers.length > 1 && !jobs.length")
    assert page.evaluate("[fi(1).stage.who, wheres]") == [who, 1], "a new text moves nobody"
    page.evaluate("whereAgain(fi(1)); null")
    page.wait_for_function("wheres == 2 && !jobs.length")


def test_who_cannot_be_seen_is_not_asked_for(studio):
    data, files = placed()
    data["assets"].append({"t": "Character", "n": "Ada", "i": "characters/mara/sheet.png", "look": "4 year old girl, 100 cm tall"})
    data["film"]["refs"].append("Ada")
    page, _ = studio.open(data, files)
    in_place(page)
    who = lambda x, z: page.evaluate("""([x, z]) => {const f = fi(1), w = f.stage.who; f.cam = {yaw: 0, pitch: 4, dist: 4, lens: 24, ty: 1}; film.pm = 'pimage';
        Object.assign(w.Mara, {x: 0, y: 0, z: .5, t: 0, h: 1.7, ps: 'stand'}); w.Ada = {x, y: 0, z, t: 0, h: 1, ps: 'stand'}; delete w.Ada.j; const c = castOf(f); return [c.P.map(q => q.a.n).sort(), guidedText(f, c).text]}""", [x, z])
    names, text = who(.9, .5)
    assert names == ["Ada", "Mara"] and "The person on the left is Mara" in text and "The person on the right is Ada" in text and "exactly 2 people" in text
    names, text = who(0, -.5)
    assert names == ["Mara"] and "exactly one person" in text
    assert who(.3, 1.2)[0] == ["Ada", "Mara"], "who stands in front hides only a little"


def test_frames_have_their_own_size_and_the_same_seed_field_as_assets(studio, comfy):
    data, files = placed()
    page, _ = studio.open(data, files)
    card(page, 1).click()
    page.wait_for_selector("[data-fmp]")
    assert page.input_value("[data-fmp]") == "2"
    box = "e => e.closest('span.sd').innerHTML.replace(/data-c?seed|roll.|title=\"[^\"]*\"|value=\"\\d+\"/g, '')"
    frame = page.eval_on_selector("[data-seed]", box)
    before = page.input_value("[data-seed]")
    page.click("[data-a=rollF]")
    assert page.input_value("[data-seed]") != before and page.evaluate("String(film.seed)") == page.input_value("[data-seed]")
    page.select_option("[data-fmp]", "1.5")
    assert page.evaluate("[film.fmp, sizeOf({fmt: '16:9', mp: 1}), sizeOf({fmt: '16:9', mp: frameMp()})]") == [
        1.5, {"width": 1344, "height": 768}, {"width": 1632, "height": 928}]
    page.evaluate("newThing('Character', () => {})")
    assert page.eval_on_selector("[data-cseed]", box) == frame


def test_a_bigger_frame_is_asked_for_and_laid_out_in_its_own_size(studio, comfy):
    page, _ = studio.open(three(), FILES)
    card(page, 1).click()
    page.evaluate("film.fmp = 1.5; fi(1).ask = 'Mara waits.'; A.gen(); null")
    page.wait_for_function("!jobs.length && fi(1).img == 'frames/frame-1.png'")
    assert "1632" in str([n["inputs"].get("width") for n in comfy.made("picture")[-1].values()])
    data, files = placed()
    page, _ = studio.open(data, files)
    in_place(page)
    # everybody stands at the same part of the picture, however big it is
    one, two = page.evaluate("[1, 2].map(k => skeletonOf(fi(1), castOf(fi(1), 1344 * k, 768 * k).P, 1344 * k, 768 * k).map(p => p.to.flat().map(v => v / k)))")
    assert one and all(abs(a - b) <= 1 for x, y in zip(one, two) for a, b in zip(x, y))
