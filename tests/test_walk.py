"""The new page used like a person would: from an empty film to clips, on the ComfyUI stand-in."""
import json

import made
from made import placed
from test_app import film, saved, stored


def until(page, ready, says):
    for _ in range(160):
        if ready():
            return
        page.wait_for_timeout(50)
    raise AssertionError(says)


def frame_of(pack, id, n=0):
    return stored(pack, id)["frames"][n]


def test_a_frame_gets_its_picture(studio, pack, comfy):
    page, id = studio.open(film(), {}, "#/frame/1")
    assert not page.get_by_label("What the picture shows").count(), "the camera and the assets say it all"
    page.click("[data-a=gen]")
    until(page, lambda: frame_of(pack, id).get("img"), "no picture")
    assert "blocked" in comfy.made("picture")[-1]["picture"]["inputs"]["prompt"] or "block model" in comfy.made("picture")[-1]["picture"]["inputs"]["prompt"]


def test_a_new_character_from_a_frame(studio, pack, comfy):
    page, id = studio.open(film(), {}, "#/frame/1")
    page.locator("[data-type=Character] button").first.click()
    page.get_by_role("button", name="New character").click()
    page.get_by_label("Name").fill("Mara")
    page.get_by_label("Description").fill("Woman of 30, short brown hair")
    page.locator("[role=dialog] [data-a=gen]").click()
    until(page, lambda: any(a["states"][0]["views"] for a in stored(pack, id).get("assets", []) if "states" in a), "no sheet")
    page.wait_for_timeout(200)
    page.click("[data-a=backC]")
    until(page, lambda: frame_of(pack, id)["links"], "not linked to the frame")
    page.evaluate("location.hash = '#/'")
    page.locator("[data-type=Character]").get_by_text("Mara").wait_for()
    assert not page.get_by_label("Add to Characters").count()


def test_a_changed_film_note_asks_to_make_the_pictures_again(studio, pack, comfy):
    page, id = studio.open(film(), {}, "#/frame/1")
    page.click("[data-a=gen]")
    until(page, lambda: frame_of(pack, id).get("img"), "no picture")
    first = frame_of(pack, id)["img"]
    page.evaluate("location.hash = '#/'")
    page.click("[data-role=art]")
    note = page.get_by_label("Visual style")
    note.fill("Watercolour")
    note.blur()
    page.get_by_text("Out of date now: 1 picture").wait_for()
    page.click("[data-answer=yes]")
    until(page, lambda: frame_of(pack, id)["img"] != first, "no new picture")
    assert "Watercolour" in comfy.made("picture")[-1]["picture"]["inputs"]["prompt"]


def test_a_place_with_a_panorama_is_painted_by_h3_image(studio, pack, comfy):
    page, id = studio.open(*placed(), "#/frame/1")
    page.click("[data-a=gen]")
    until(page, lambda: frame_of(pack, id).get("img", "").startswith("frames/frame-1"), "no picture")
    sent = comfy.made("picture")[-1]
    assert sent["picture"]["inputs"]["model"] == "h3image" and "lines1" not in sent
    assert "panorama" in sent["flat"]["inputs"]["image"], "what the room is made of is read from it"


def test_people_stand_in_a_real_place(studio, pack, comfy):
    data, files = placed()
    data["film"]["pm"] = "qwen"
    page, id = studio.open(data, files, "#/frame/1")
    page.click("[data-a=gen]")
    until(page, lambda: (frame_of(pack, id).get("stage") or {}).get("who") and frame_of(pack, id).get("img", "").startswith("frames/frame-1"), "no picture")
    who = frame_of(pack, id)["stage"]["who"]
    assert len(who) == 1, "everybody is in the place without a word"
    sent = comfy.made("picture")[-1]
    file = lambda name: sent[name]["inputs"]["image"]
    assert "camera/lines-" in file("lines1") and "camera/mannequin-" in file("body1") and "look1" in sent and file("place").endswith("room.png")
    words = json.loads(sent["picture"]["inputs"]["people"])[0]["words"]
    assert "{pose}" in words and "cooking" not in words


def test_a_preview_and_its_deletion(studio, pack, comfy):
    page, id = studio.open(film(), {}, "#/frame/1")
    page.click("[data-a=preview]")
    page.locator("video").first.wait_for(state="attached")
    page.click("[data-a=delClip]")
    page.click("[data-answer=yes]")
    until(page, lambda: not page.locator("video").count(), "the clip is still there")


def test_run_makes_the_film(studio, pack, comfy):
    page, id = studio.open(film(), {}, "#/")
    page.click("[data-a=run]")
    until(page, lambda: stored(pack, id)["film"].get("last"), "no film")
    page.click("[data-a=watch]")
    assert page.locator("[role=dialog] video").count()


def test_frames_and_scenes_come_and_go(studio, pack):
    page, id = studio.open(film(), {}, "#/frame/1")
    page.locator("[data-a=add]").first.click()
    until(page, lambda: len(stored(pack, id)["frames"]) == 3, "no new frame")
    page.locator("[data-a=addscene]").click()
    until(page, lambda: len(stored(pack, id)["scenes"]) == 2, "no new scene")
    page.evaluate("location.hash = '#/frame/1'")
    page.locator("[data-panel] [data-a=del]").click()
    page.click("[data-answer=yes]")
    until(page, lambda: len(stored(pack, id)["frames"]) == 2, "the frame is still there")
    page.locator("body").press("Control+z")
    until(page, lambda: len(stored(pack, id)["frames"]) == 3, "undo did not bring it back")


def test_a_frame_shows_another_state(studio, pack):
    page, id = studio.open(*placed(), "#/")
    page.click("[data-a=quality]")
    page.get_by_role("option", name="Final").click()
    saved(page, pack, id)
    mara = next(a["id"] for a in stored(pack, id)["assets"] if a["n"] == "Mara")
    page.evaluate(f"location.hash = '#/asset/{mara}'")
    page.click("[data-a=addState]")
    page.click("[data-a=addCopy]")
    until(page, lambda: len(next(a for a in stored(pack, id)["assets"] if a["id"] == mara)["states"]) == 2, "no new state")
    page.evaluate("location.hash = '#/frame/1'")
    page.locator("[data-type=Character]").get_by_role("combobox").first.click()
    page.get_by_role("option").nth(1).click()
    until(page, lambda: any(link["a"] == mara and link.get("s") for link in frame_of(pack, id)["links"]), "the frame has no state")


def test_a_character_is_posed_for_its_sheet(studio, pack, comfy):
    page, id = studio.open(*placed(), "#/")
    page.click("[data-a=quality]")
    page.get_by_role("option", name="Final").click()
    saved(page, pack, id)
    mara = next(a["id"] for a in stored(pack, id)["assets"] if a["n"] == "Mara")
    page.evaluate(f"location.hash = '#/asset/{mara}'")
    hand = page.locator("[role=dialog] [role=group][aria-label*='Scroll to zoom'] img").first
    assert hand.evaluate("e => getComputedStyle(e).cursor") == "grab"
    page.locator("[role=dialog] [data-a=editA]").first.click()
    page.get_by_role("tab", name="Panorama").last.click()
    pose = page.get_by_label("Pose", exact=True)
    pose.fill("Sit")
    page.get_by_role("button", name="Set pose").click()
    page.get_by_label("Turn right").click()
    undo = page.get_by_label("Undo the last change to a figure (Ctrl+Z)")
    undo.click()
    assert pose.input_value() == "Sit"
    undo.click()
    assert pose.input_value() == "Stand" and not undo.count()
    pose.fill("Leaning on a wall")
    page.get_by_role("button", name="Set pose").click()
    page.get_by_role("button", name="Try again").wait_for()
    page.locator("[data-place=editor] [data-a=gen]").click()
    until(page, lambda: comfy.made("picture"), "no sheet")


def test_picture_and_camera_share_one_place_under_a_floating_toolbar(studio, pack, comfy):
    page, id = studio.open(*placed(), "#/frame/1", width=1600, height=950)

    def box(selector):
        return {k: round(v) for k, v in page.locator(selector).last.bounding_box().items()}

    def both():
        page.get_by_role("tab", name="Picture").last.click()
        picture = box("[data-stage-size]")
        page.get_by_role("tab", name="Panorama").last.click()
        page.locator("[data-grip]").last.wait_for()
        assert box("[data-stage-size]") == picture

    both()
    page.click("[data-a=maxi]")
    both()
    at = box("[data-grip]")
    page.mouse.move(at["x"] + 60, at["y"] + 15)
    page.mouse.down()
    page.mouse.move(at["x"] - 140, at["y"] + 95, steps=4)
    page.mouse.up()
    assert box("[data-grip]") == {**at, "x": at["x"] - 200, "y": at["y"] + 80}
    page.click("[data-a=panelMin]")
    assert page.locator("[data-net]").count() == 0
    page.reload()
    page.get_by_role("tab", name="Panorama").last.click()
    page.click("[data-a=panelMin]")
    page.locator("[data-net]").wait_for()
    page.set_viewport_size({"width": 504, "height": 1200})
    both()
    page.set_viewport_size({"width": 1600, "height": 950})
    mara = next(a["id"] for a in stored(pack, id)["assets"] if a["n"] == "Mara")
    page.evaluate(f"location.hash = '#/asset/{mara}'")
    fit, picture = box("[data-z=fit]"), box("[data-place=asset] [role=group][aria-label*=Scroll]")
    assert abs(picture["y"] + picture["height"] - fit["y"] - fit["height"] - 8) < 3, "the zoom buttons lie in the corner of the picture"
    assert page.locator("[data-as=how]").count() == 0
    page.locator("[data-a=editA]").first.click()
    both()
    at = box("[data-turntable]")
    page.mouse.move(at["x"] + 50, at["y"] + 40)
    page.mouse.down()
    page.mouse.move(at["x"] + 130, at["y"] - 60, steps=4)
    page.mouse.up()
    assert box("[data-turntable]") == {**at, "x": at["x"] + 80, "y": at["y"] - 100}
    page.mouse.move(at["x"] + 130, at["y"] - 60)
    page.mouse.down()
    page.mouse.move(5, 940, steps=4)
    page.mouse.up()
    stage, small = box("[data-stage-size]"), box("[data-turntable]")
    assert small["x"] == stage["x"] and abs(small["y"] + small["height"] - stage["y"] - stage["height"]) < 3, "it never leaves the view"


def test_only_drawings_on_the_current_picture_reach_the_clip(studio, pack, comfy):
    data, files = placed()
    mark = lambda note: {"id": note, "c": "red", "s": [[[.2, .5], [.7, .4]]], "note": note}
    data["frames"][0].update(img="frames/new.png", vers=["frames/old.png", "frames/new.png"], v=1, says="Note one. Note two.",
                             dws=[{"id": "d1", "img": "frames/old.png", "marks": [mark("Note one")]}, {"id": "d2", "img": "frames/new.png", "marks": [mark("Note two")]}])
    pic = made.png(size=(1376, 736))
    page, _ = studio.open(data, {**files, "frames/old.png": pic, "frames/new.png": pic}, "#/frame/1")
    assert page.locator("[data-warning]").count() == 1
    page.locator("summary", has_text="What H3 receives").click()
    text = page.locator("details[open]", has=page.locator("summary", has_text="What H3 receives"))
    text.get_by_text("Note two.").first.wait_for()
    assert "Note one" not in text.inner_text()


def test_film_scene_and_notes_in_three_columns(studio, pack, comfy):
    page, film_id = studio.open(*placed(), "#/", width=1600, height=950)
    page.set_default_timeout(3000)
    story = page.locator("[data-panel] [data-n=story]")
    story.fill("A nurse finds a letter")
    story.blur()
    page.locator("[data-role=art]").click()
    style = page.locator("[data-panel] [data-n=style]")
    style.fill("Warm and grainy")
    style.blur()
    page.get_by_role("button", name="Not now").click()
    film = page.locator("[data-timeline] [data-pk=film]")
    assert "A nurse finds a letter" in film.inner_text(), "the main view keeps the director's words"

    def reaches_the_bottom():
        strip = page.locator("[data-panel] [data-frames]").first.bounding_box()
        panel = page.locator("[data-panel]").bounding_box()
        left = panel["y"] + panel["height"] - strip["y"] - strip["height"]
        assert 0 <= left < 32, left

    reaches_the_bottom()
    page.locator("[data-pk=scene]").first.click()
    page.wait_for_function("() => document.querySelector('[data-title]').textContent === 'Scene 1'")
    reaches_the_bottom()
    page.locator("[data-a=maxi]").click()
    page.wait_for_timeout(200)
    reaches_the_bottom()
    page.locator("[data-a=maxi]").click()
    film.click()
    assert style.input_value() == "Warm and grainy"
    page.wait_for_timeout(1500)
    page.reload()
    page.locator("[data-role=art]").click()
    assert style.input_value() == "Warm and grainy", "a note of the film is still there after a reload"


def test_a_deleted_scene_takes_its_clips_along(studio, pack, comfy):
    data, files = placed()
    data["film"]["renders"] = {"old": "clips/preview-1-5.mp4"}
    page, id = studio.open(data, {**files, "clips/preview-1-5.mp4": b"x", "clips/clip-1.mp4": b"x", "clips/preview-3-1.mp4": b"x"}, "#/scene/1")
    page.set_default_timeout(3000)
    page.locator("[data-a=delS]").click()
    page.get_by_text("(2 files").wait_for()
    page.click("[data-answer=yes]")
    clips = lambda: page.evaluate(f"fetch('/anystudio/clips/{id}').then((r) => r.json())")
    until(page, lambda: [c["file"] for c in clips()] == ["clips/preview-3-1.mp4"], "its clips are still there")
    assert len(stored(pack, id)["scenes"]) == 1
    page.locator("body").press("Control+z")
    until(page, lambda: len(stored(pack, id)["scenes"]) == 2, "undo did not bring the scene back")
    assert not stored(pack, id)["film"]["renders"], "a deleted clip is still named"


def test_drawing_fills_the_screen(studio, pack, comfy):
    page, id = studio.open(*placed(), "#/frame/1", width=1600, height=950)
    page.set_default_timeout(3000)
    page.click("[data-a=drawOnF]")
    board = page.locator("[role=dialog] [data-pic]")
    board.wait_for()
    page.wait_for_timeout(300)
    box = board.bounding_box()
    assert box["width"] > 1000, box
    page.mouse.move(box["x"] + 200, box["y"] + 200)
    page.mouse.down()
    page.mouse.move(box["x"] + 600, box["y"] + 300, steps=4)
    page.mouse.up()
    note = page.get_by_label("Note for this drawing")
    note.fill("She turns to the window")
    bottom = note.bounding_box()
    assert bottom["y"] + bottom["height"] < 950
    page.keyboard.press("Escape")
    until(page, lambda: not note.count(), "the note is still open")
    assert board.count(), "Escape closes the note first"
    page.keyboard.press("Escape")
    until(page, lambda: not board.count(), "the drawing is still open")
    row = page.get_by_text("She turns to the window")
    row.hover()
    row.click()
    board.wait_for()
    page.click("[data-a=drawDone]")


def test_the_button_and_the_app_view_inside_comfyui(studio, new_film):
    id = new_film(*placed())
    page = studio.page("/")
    page.wait_for_function("comfy.extension")
    page.evaluate("""id => { const n = {comfyClass: 'AnyStudio', widgets: [{name: 'project', value: id}], addDOMWidget(a, b, e) { document.body.append(e) }}; comfy.extension.nodeCreated(n); comfy.graph.nodes.push(n) }""", id)
    app = page.frame_locator("iframe[title=AnyStudio]")
    app.locator("[data-a=films]", has_text="Test film").wait_for()
    box = page.locator("dialog").bounding_box()
    assert (box["x"], round(box["y"]), box["width"]) == (0, 40, 1400), "it fills the App view"
    app.locator("[data-a=goBig]").click()
    page.locator("dialog:modal").wait_for()
    app.locator("[data-a=unbig]").click()
    page.locator("dialog:not(:modal)[open]").wait_for()
    other = new_film({**placed()[0], "name": "Second"}, placed()[1])
    app.locator("[data-a=films]").click()
    app.locator(f'[data-a=openFilm][data-id="{other}"]').click()
    page.wait_for_function("id => comfy.graph.nodes[0].widgets[0].value == id", arg=other)


def test_the_columns_of_the_drawer_can_be_resized(studio, pack):
    page, id = studio.open(*placed(), "#/", width=1600, height=950)
    divider = lambda n: page.locator(f"[data-divider='{n}']")
    left = lambda n: round(divider(n).bounding_box()["x"])
    first, second = left(0), left(1)
    at = divider(1).bounding_box()
    page.mouse.move(at["x"] + 5, at["y"] + 200)
    page.mouse.down()
    page.mouse.move(at["x"] - 95, at["y"] + 200, steps=4)
    page.mouse.up()
    assert abs(left(1) - second + 100) < 3 and left(0) == first
    page.evaluate("location.hash = '#/frame/1'")
    page.locator("[data-frame='1'] [data-divider='1']").wait_for()
    assert abs(left(1) - second + 100) < 3, "a frame has the same columns"
    page.reload()
    divider(1).wait_for()
    assert abs(left(1) - second + 100) < 3, "the width is kept"
    divider(0).focus()
    page.keyboard.press("ArrowRight")
    assert left(0) > first
    divider(0).dblclick()
    assert (left(0), left(1)) == (first, second)
