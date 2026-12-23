"""The whole app in a real browser: real clicks, real saving, and a stand-in for ComfyUI that makes flat pictures and clips."""
import json
import os
import re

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


def test_dragging_the_camera_in_the_view_and_on_the_plan(studio):
    page, _ = studio.open(three(), FILES)
    card(page, 1).click()
    page.click("#insp [data-a=utab][data-t=cam]")
    drag(page, page.locator(".cv canvas"), (-60, 20))
    turned = page.evaluate("fi(1).cam")
    assert (turned["yaw"], turned["pitch"], turned["dist"]) == (30, 14, 5.2)
    drag(page, page.locator(".cp .map button.me"), (0, -25))
    moved = page.evaluate("fi(1).cam")
    assert moved["dist"] < 5.2 and moved["pitch"] == 14 and saved(page)["frames"][0]["cam"] == moved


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
    assert "Remove every person" in comfy.made("picture")[0]["text"]["inputs"]["prompt"], "the place is kept without her"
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
    assert page.evaluate("assets[2].i") == "characters/ivo/sheet.png" and "Old man, grey beard." in comfy.made("picture")[0]["text"]["inputs"]["prompt"]


def test_a_new_prop_from_words_goes_into_the_frame(studio, comfy):
    data = three()
    data["film"]["pm"] = "klein"
    page, id = studio.open(data, FILES)
    card(page, 1).click()
    page.click('[data-a=pick][data-k="gProp"]')
    page.click("[data-a=newF][data-c=Prop]")
    page.click("[data-a=saveC]")
    page.locator("#cerr", has_text="Give the prop a name").wait_for()
    page.fill("[data-ck=n]", "Brass lantern")
    page.click("[data-a=saveC]")
    page.locator("#cerr", has_text="Make the prop first, or choose a picture").wait_for()
    page.click("[data-a=sheetC]")
    page.locator("#cerr", has_text="describe the prop").wait_for()
    page.fill("[data-ck=look]", "Four glass panes")
    page.fill("[data-ck=wear]", "Dented")
    page.click("[data-a=sheetC]")
    page.wait_for_function("C?.sheet")
    page.click("[data-a=saveC]")
    page.wait_for_function("assets.length == 3 && !dlg.open")
    data = saved(page)
    how = data["assets"][2].pop("made")
    assert how["pm"] == "klein" and how["look"] == "Four glass panes" and "one single object" in how["prompt"]
    assert data["assets"][2] == {"t": "Prop", "n": "Brass lantern", "i": "props/brass-lantern/brass-lantern.png", "look": "Four glass panes. Dented."}
    assert data["frames"][0]["refs"] == ["Brass lantern"] and os.path.isfile(os.path.join(INPUT, "storyboard", id, data["assets"][2]["i"]))
    sent = comfy.made("picture")[0]
    assert "Flux3PDDLoader" in [n["class_type"] for n in sent.values()], "the chosen picture model makes it"
    assert "one single object: Brass lantern. Four glass panes. Dented." in sent["text"]["inputs"]["text"]


def test_a_new_background_is_the_same_place_without_people(studio, comfy):
    data = three()
    data["film"]["format"] = "9:16"
    page, _ = studio.open(data, FILES)
    page.click("#tb [data-a=assets]")
    page.click("[data-a=goL][data-c=Background]")
    page.click("[data-a=newR]")
    page.fill("[data-ck=n]", "Night room")
    page.fill("[data-ck=wear]", "Blue moonlight")
    page.click('[data-a=picC][data-i="frames/a.png"]')
    page.click("[data-a=sheetC]")
    page.wait_for_function("C?.sheet")
    page.click("[data-a=saveC]")
    page.locator("#dlg .crumb", has_text="Night room").wait_for()
    sent = comfy.made("picture")[0]
    assert sent["text"]["inputs"]["prompt"].startswith("Remove every person from <image1>") and "Change only this: Blue moonlight." in sent["text"]["inputs"]["prompt"]
    assert (sent["size"]["inputs"]["width"], sent["size"]["inputs"]["height"]) == (768, 1344), "in the format of the film"
    assert saved(page)["assets"][-1]["t"] == "Background"


def test_a_picture_can_be_saved_as_a_background_as_it_is(studio, comfy, tmp_path):
    (tmp_path / "My street.png").write_bytes(made.png())
    page, _ = studio.open(three(), FILES)
    card(page, 3).click()
    page.click('[data-a=pick][data-k="gBackground"]')
    page.click("[data-a=newF][data-c=Background]")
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
    page.set_input_files("[data-up=C]", [str(tmp_path / "Coat.png"), str(tmp_path / "Face.png")])
    assert page.locator("#isS").count() == 0, "only one picture can already be a sheet"
    page.fill('[data-cu="0"]', "the coat")
    page.click('[data-a=topC][data-n="1"]')
    assert page.input_value('[data-cu="1"]') == "the coat", "the note stays with its picture"
    page.click('[data-a=picC][data-i="frames/a.png"]')
    page.click('[data-a=saveC]')
    page.locator("#cerr", has_text="Make the character sheet first").wait_for()
    page.click("[data-a=sheetC]")
    page.wait_for_function("C?.sheet")
    sent = comfy.made("picture")[0]
    names = [sent[f"image{n}"]["inputs"]["image"].split("/")[-1].split(" ")[0] for n in (1, 2, 3)]
    assert names == ["face.png", "coat.png", "a.png"]
    text = sent["text"]["inputs"]["prompt"]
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
    page.set_input_files("[data-up=C]", many)
    page.locator("#cerr", has_text="Up to 6 pictures").wait_for()
    assert page.locator("[data-cu]").count() == 6
    for _ in range(5):
        page.click('[data-a=outC][data-n="1"]')
    page.click('[data-a=picC][data-i="frames/a.png"]')
    page.fill('[data-cu="1"]', "the lamp")
    page.click("[data-a=sheetC]")
    page.wait_for_function("C?.sheet")
    text = comfy.made("picture")[0]["text"]["inputs"]["prompt"]
    assert text.startswith("Edit <image1>. Add this from <image2>") and "the lamp." in text and "Remove every person" in text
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
    page.fill("#ahow", "always wet hair")
    page.locator("#ahow").blur()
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
    page.set_input_files("[data-up=C]", str(tmp_path / "plan.png"))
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
    text = sent["text"]["inputs"]["prompt"]
    assert "dining table on the right" in text and "samples of the colours" in text and "Evening." in text
    asset = saved(page)["assets"][-1]
    assert asset["made"]["room"]["boxes"][0]["n"] == "dining table" and asset["made"]["prompt"] == text
    # everything is shown again, and can be used for the next one
    page.evaluate("view('Flat')")
    shown = page.locator(".mfrom").inner_text()
    assert all(w in shown for w in ("Evening", "Floor plan", "Only colours and materials", "dining table", "Qwen")), shown
    page.click("[data-a=remake]")
    page.wait_for_function("C?.room")
    assert page.input_value("[data-ck=n]") == "Flat 2" and page.input_value("[data-ck=wear]") == "Evening" and page.input_value('[data-rb="0"]') == "dining table"
    page.evaluate("C.room.boxes[0].n = 'desk'")
    assert saved(page)["assets"][-1]["made"]["room"]["boxes"][0]["n"] == "dining table", "the first one keeps its values"


def test_an_older_character_shows_its_description(studio, comfy):
    data = three()
    data["assets"][0].update(look="Red <b>hair</b>", wear="Coat")
    page, _ = studio.open(data, FILES)
    page.evaluate("n => view(n)", data["assets"][0]["n"])
    assert "Red <b>hair</b>" in page.locator(".mfrom").inner_text() and "Coat" in page.locator(".mfrom").inner_text()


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
    page.set_input_files("[data-vadd]", str(tmp_path / "lamp.png"))
    page.locator("[data-vn='1']").fill("From above")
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
    assert "/camera/blocks-" in sent["image1"]["inputs"]["image"] and "Paint over <image1>" in sent["text"]["inputs"]["prompt"]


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
    assert len(comfy.made("clip")) == 3 and "The window." in comfy.made("clip")[-1]["text"]["inputs"]["prompt"]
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
    assert "Restore <image1>" in comfy.made("picture")[0]["text"]["inputs"]["prompt"]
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
