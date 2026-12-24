"""The app's own rules: lengths, curves, what is rendered again, what the models are asked. Its functions are called in the browser, exactly as they are shipped."""
import json

import pytest

import made

STEADY = [{"x": 0, "y": 0, "b": [.33, 0]}, {"x": 1, "y": 0, "a": [-.33, 0]}]
RISING = [{"x": 0, "y": -1, "b": [.5, 0]}, {"x": 1, "y": 1, "a": [-.3, 0]}]
MARA = {"t": "Character", "n": "Mara", "i": "characters/mara/mara.png"}
ROOM = {"t": "Background", "n": "Old room", "i": "backgrounds/room/room.png"}
FILES = {f: made.png() for f in ("frames/a.png", "frames/b.png", "frames/c.png", "characters/mara/mara.png", "characters/mara/back.png", "backgrounds/room/room.png")}


def three(**more):
    """Two frames joined by a transition, then one in the next scene."""
    return made.film([made.frame(1, img="frames/a.png", chars=["Mara"], script="Mara listens."), made.frame(2, img="frames/b.png", chars=["Mara"]), made.frame(3, img="frames/c.png", sc=2)],
                     [made.scene(1), made.scene(2, "EXT. STREET - NIGHT")], trans={"1": {"text": "Whip pan", "len": 1}}, assets=[MARA, ROOM], **more)


@pytest.fixture
def app(studio):
    return studio.open(three(), FILES)[0]


# ---------- pacing and speed

@pytest.mark.parametrize("weights, length", [([3, 3, 3], 9), ([1, 2, 4], 10), ([1] * 7, 5.3), ([5, .5, 5], 60), ([1, 1], .2)])
@pytest.mark.parametrize("shape", ["Steady", "Build up", "Calm down", "Peak", "Pause"])
def test_pacing_keeps_the_length_of_the_scene(app, shape, weights, length):
    parts = app.evaluate("([w, k, n]) => share(w, FLOWS[k](), n)", [weights, shape, length])
    assert round(sum(parts), 6) == max(length, .5 * len(weights)) and min(parts) >= .5


def test_what_the_pacing_shapes_mean(app):
    share = lambda shape: app.evaluate("k => share([1, 1, 1, 1, 1], FLOWS[k](), 20)", shape)
    assert share("Steady") == [4] * 5
    up, down, peak = share("Build up"), share("Calm down"), share("Peak")
    assert up == sorted(up, reverse=True) and down == sorted(down), "building up means shorter and shorter frames"
    assert min(peak) == peak[2]


def test_a_steady_curve_keeps_the_proportions(app):
    assert app.evaluate("p => share([1, 2, 1], p, 12)", STEADY) == [3, 6, 3]


def test_a_curve_goes_through_its_points_and_stays_in_bounds(app):
    points = [{"x": 0, "y": 0, "b": [.9, 9]}, {"x": .4, "y": 1, "a": [-.9, 0], "b": [.9, -9]}, {"x": 1, "y": -2, "a": [-.9, 0]}]
    y = app.evaluate("p => { const v = curve(p); return [0, .4, 1, ...Array.from({length: 99}, (_, i) => i / 98)].map(x => Math.log2(v(x))) }", points)
    assert y[:3] == pytest.approx([0, 1, -2], abs=.01) and max(y) <= 2 and min(y) >= -2


def test_a_point_added_to_a_curve_lies_on_it_and_hardly_bends_it(app):
    before, after = app.evaluate("""p => { scenes[0].pace = p; const all = () => Array.from({length: 21}, (_, i) => curve(scenes[0].pace)(i / 20)), a = all(); flowAdd(scenes[0], .5); return [a, all()] }""", RISING)
    assert after[10] == pytest.approx(before[10]) and after == pytest.approx(before, rel=.2)
    assert app.evaluate("scenes[0].pace.length") == 3 and not app.evaluate("flowAdd(scenes[0], .505)"), "no two points in one place"


@pytest.mark.parametrize("y, seconds", [(0, 6), (1, 3), (-1, 12)])
def test_speed_changes_how_long_the_scene_plays(app, y, seconds):
    app.evaluate("y => { scenes[0].speed = [{x: 0, y, b: [.33, 0]}, {x: 1, y, a: [-.33, 0]}] }", y)
    assert app.evaluate("clipDur(inS(scenes[0]))") == pytest.approx(seconds)
    sent = app.evaluate("filmClips()")
    assert ("speed" in sent[0]) == (y != 0) and "speed" not in sent[1]
    if y:
        assert set(sent[0]["speed"]) == {2 ** y} and len(sent[0]["speed"]) == 6 * 12 + 1


def test_the_app_and_the_film_agree_on_the_length(app, pack):
    app.evaluate("p => { scenes[0].speed = p; scenes[0].out = {k: 'dissolve', len: 1.2} }", RISING)
    clips = [pack.film.Clip("", c["seconds"], c.get("speed"), c.get("next", {}).get("k"), c.get("next", {}).get("len", 0)) for c in app.evaluate("filmClips()")]
    assert app.evaluate("filmLen()") == pytest.approx(pack.film.plan(clips)[-1].end, abs=.05)


def test_effects_between_scenes(app):
    assert app.evaluate("filmLen()") == 9
    for effect, length in (("dissolve", 8), ("wipe", 8), ("black", 9), ("white", 9)):
        app.evaluate("k => { scenes[0].out = {k, len: 1} }", effect)
        assert app.evaluate("filmLen()") == length
    app.evaluate("scenes[0].out = {k: 'dissolve', len: 5}")
    assert app.evaluate("fxLen(fi(2))") == 1.5, "at most half of the shorter clip"


# ---------- what has to be rendered again

def test_only_what_changed_is_rendered_again_and_undoing_finds_the_old_clip(app):
    state = "clips().map(c => !!rendered(c))"
    app.evaluate("clips().forEach((c, i) => film.renders[keyOf(c)] = `clips/${i}.mp4`)")
    assert app.evaluate(state) == [True, True]
    for change, back in [("fi(3).script = 'New words'", "fi(3).script = ''"), ("fi(3).dur = 4", "fi(3).dur = 3"), ("fi(3).cam.yaw = 90", "fi(3).cam.yaw = 0"),
                         ("fi(3).img = 'frames/a.png'", "fi(3).img = 'frames/c.png'"), ("fi(3).chars = ['Mara']", "fi(3).chars = []"), ("scenes[1].d.photo.light = 'Neon'", "delete scenes[1].d.photo.light")]:
        app.evaluate(change)
        assert app.evaluate(state) == [True, False], change
        app.evaluate(back)
        assert app.evaluate(state) == [True, True], back


def test_what_never_needs_rendering_again(app):
    app.evaluate("clips().forEach((c, i) => film.renders[keyOf(c)] = `clips/${i}.mp4`)")
    app.evaluate("p => { scenes[0].speed = p; scenes[0].out = {k: 'black', len: 1}; scenes[0].plan = {i: 'maps/a.png', x: 0, y: 0, w: 5, a: 1, r: 0}; scenes[0].d.director.mood = 'Calm' }", RISING)
    app.evaluate("film.moved['characters/mara/new.png'] = MARA_WAS = 'characters/mara/mara.png'; assets[0].i = 'characters/mara/new.png'".replace("MARA_WAS = ", ""))
    assert app.evaluate("clips().every(rendered)"), "speed, effects, floor plans, a director's notes and moved files"


def test_removing_a_transition_makes_two_clips(app):
    assert app.evaluate("clips().map(c => c.map(f => f.id))") == [[1, 2], [3]]
    app.evaluate("delete trans[1]")
    assert app.evaluate("clips().map(c => c.map(f => f.id))") == [[1], [2], [3]]


def test_a_transition_after_the_last_frame_is_ignored(app):
    app.evaluate("trans[3] = {text: 'Dissolve', len: 1}")
    assert app.evaluate("clips().length") == 2


def test_h3_can_make_15_seconds_at_most(app):
    app.evaluate("fi(1).dur = 12")
    assert not app.evaluate("over(clips()[0])")
    app.evaluate("fi(1).dur = 12.5")
    assert app.evaluate("over(clips()[0])")


# ---------- what the models are asked

def test_notes_pass_from_the_film_to_the_scene_to_the_frame(app):
    light = lambda: app.evaluate("get(fi(1), 'photo', 'lens')")
    app.evaluate("film.photo.lens = 'Wide'")
    assert light() == "Wide"
    app.evaluate("scenes[0].d.photo.lens = 'Long'")
    assert light() == "Long" and app.evaluate("get(fi(3), 'photo', 'lens')") == "Wide"


def test_references_pass_down_and_can_be_left_out(app):
    names = lambda id: app.evaluate("id => refs('frame', id).map(a => a.n)", id)
    app.evaluate("scenes[0].d.art.set = 'Old room'")
    assert names(1) == ["Mara", "Old room"] and names(3) == []
    app.evaluate("scenes[0].refs = ['Mara']; fi(2).chars = []; fi(2).skip = ['Mara']")
    assert "Mara" not in names(2)


def test_the_clip_request(app):
    r = app.evaluate("clipReq(clips()[0])")
    assert r["seconds"] == 6 and (r["width"], r["height"], r["fast"]) == (1344, 768, True)
    assert r["keyframes"] == [{"image": "frames/a.png", "at": 0}, {"image": "frames/b.png", "at": 3}]
    assert r["refs"] == ["characters/mara/mara.png"]
    assert "From 0.00 to 3.00 seconds" in r["prompt"] and "Mara listens." in r["prompt"] and "Whip pan" in r["prompt"] and "<Picture 1>" in r["prompt"]
    app.evaluate("film.q = 'Final'")
    assert app.evaluate("[clipReq(clips()[0]).width, 'fast' in clipReq(clips()[0])]") == [1344, False]


def test_the_small_drafts_of_before_are_still_good(app):
    app.evaluate("clips().forEach((c, i) => film.renders[small(() => keyOf(c))] = `clips/${i}.mp4`)")
    assert app.evaluate("clips().every(rendered) && SMALL === false")
    app.evaluate("film.takes[baseOf(clips()[0])] = 1")  # asked for again: the new kind
    assert not app.evaluate("rendered(clips()[0])")


def test_a_still_camera_and_nobody_else(app):
    firm = lambda set="": app.evaluate("""set => { const f = frames.at(-1); f.d = {...f.d, photo: {move: 'No camera movement'}}; f.end = null; f.chars = ['Mara']; f.action = 'Mara reads a letter.'; f.says = f.script = '';
        eval(set); const b = clipReq([f]), key = keyOf([f]), r = firm([f], b); return {was: b.prompt, now: r.prompt, same: key == keyOf([f]), keys: b.keyframes.length} }""", set)
    r = firm()
    assert r["same"] and "No camera movement" in r["was"] and "No camera movement" not in r["now"] and "locked on a tripod" in r["now"]
    assert "exactly one person" in r["now"] and "who stays in the picture. Nobody else" in r["now"]
    assert "tripod" not in firm("f.d.photo.move = 'Slow push in'")["now"]
    assert "tripod" in firm("f.action = 'Mara talks to a waiter.'")["now"] and "Nobody else" not in firm("f.action = 'Mara talks to a waiter.'")["now"], "the text brings in somebody"
    leaves = firm("f.action = 'Mara leaves the room.'")["now"]
    assert "exactly one person" in leaves and "stays in the picture" not in leaves
    whip = app.evaluate("(() => { const f = fi(1); f.d = {...f.d, photo: {move: 'No camera movement'}}; return firm([f], clipReq([f])).prompt })()")
    assert "tripod" not in whip, "its transition moves the camera"
    two = firm("assets.push({t: 'Character', n: 'Ben', i: 'characters/mara/mara.png'}); f.chars = ['Mara', 'Ben']")["now"]
    assert "exactly 2 people" in two and "each of them only once" in two


def test_several_views_go_out_as_one_numbered_grid(app):
    app.evaluate("assets[0].vs = [{i: 'characters/mara/back.png', n: 'back view'}]")
    r = app.evaluate("clipReq(clips()[0])")
    assert r["refs"] == [{"grid": ["characters/mara/mara.png", "characters/mara/back.png"]}] and "number 2 is back view" in r["prompt"]


def test_a_character_from_behind_gets_the_back_view(app):
    app.evaluate("assets[0].vs = [{i: 'characters/mara/back.png', n: 'back view'}]; fi(1).ask = 'Mara stands at the window.'")
    seen = lambda: app.evaluate("fitView(fi(1), assets[0]).i")
    assert seen().endswith("mara.png")
    app.evaluate("fi(1).cam.yaw = 180")
    assert seen().endswith("back.png")
    app.evaluate("fi(1).cam.yaw = 0; fi(1).ask = 'Mara, seen from behind.'")
    assert seen().endswith("back.png")


@pytest.mark.parametrize("model", ["qwen", "klein", "pimage"])
def test_a_picture_request_names_every_picture_it_sends(app, model):
    app.evaluate("m => { film.pm = m; assets[0].vs = [{i: 'characters/mara/back.png', n: 'back view'}]; scenes[0].d.art.set = 'Old room'; fi(1).ask = 'Mara waits.' }", model)
    r = app.evaluate("picReq(fi(1))")
    assert "Mara waits." in r["text"] and r["im"]
    assert [n for n in range(1, len(r["im"]) + 1) if f"<image{n}>" not in r["text"]] == [] and f"<image{len(r['im']) + 1}>" not in r["text"]


def test_people_only_material_is_never_sent(app):
    app.evaluate("scenes[0].plan = {i: 'maps/secret.png', x: 0, y: 0, w: 5, a: 1, r: 0}; assets.push({t: 'Other', n: 'Note', i: 'other/note.png', team: true}); fi(1).refs = ['Note']; fi(1).ask = 'x'")
    sent = json.dumps(app.evaluate("[clipReq(clips()[0]), picReq(fi(1))]"))
    assert "secret" not in sent and "note.png" not in sent


# ---------- floor plan and camera

@pytest.mark.parametrize("turned, corner", [(0, [-1, -1.5]), (90, [1.5, -1]), (180, [1, 1.5])])
def test_the_corners_of_a_floor_plan(app, turned, corner):
    assert app.evaluate("r => plCorners({x: 0, y: 0, w: 2, a: 1.5, r})[0]", turned) == pytest.approx(corner)


def test_the_map_and_the_set_are_the_same_place(app):
    m = app.evaluate("""() => { fi(1).cam.yaw = 90; scenes[0].plan = {i: 'frames/a.png', x: 1, y: 2, w: 8, a: 1, r: 0}; const {v, L} = sceneMap(1, true), [x, z] = L[0].cam, [u, q] = v.px(x, z); return {cam: [x, z], back: v.back(u, q), on: [u, q]} }""")
    assert m["back"] == pytest.approx(m["cam"]) and m["cam"][0] > 4 and abs(m["cam"][1]) < .01
    assert 0 < m["on"][0] < 204 and 0 < m["on"][1] < 236


def test_scenes_in_the_same_place_share_a_floor_plan(app):
    app.evaluate("scenes.forEach(s => s.d.art.set = 'Old room'); scenes[0].plan = {i: 'frames/a.png', x: 0, y: 0, w: 5, a: 1, r: 0}")
    assert app.evaluate("planOf(scenes[1])?.i") == "frames/a.png"
    app.evaluate("scenes[1].d.art.set = 'Street'")
    assert app.evaluate("planOf(scenes[1])") is None


def test_changing_the_format_keeps_a_drawing_on_its_place_in_the_picture(app):
    app.evaluate("() => { const f = fi(1); f.dws = [{id: 'd', img: f.img, marks: [{id: 1, c: 'red', s: [[[.3, .7], [.5, .5]]]}]}]; f.dk = 'd'; setFormat('1:1') }")
    away = app.evaluate("fi(1).dws[0].marks[0].s[0]")
    assert away[1] == [.5, .5] and away[0][0] < .3
    app.evaluate("setFormat('16:9')")
    assert app.evaluate("fi(1).dws[0].marks[0].s[0][0]") == pytest.approx([.3, .7])
