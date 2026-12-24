"""Draws the made-up scene with the old and the new stage and compares pixels, exports and gestures.

Start a dev server in ui/ (npx vite --port 5199), then:
    python scripts/compare-stage.py http://localhost:5199 [screenshot.png]
"""
import json
import sys

from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5199"
shot = sys.argv[2] if len(sys.argv) > 2 else None
problems = []


def same(d):
    """Equal, or the noise of the browser: the old code alone draws a few pixels one level apart from one redraw to the next."""
    return d["pixels"] == 0 or (d["max"] <= 1 and 0 < d["pixels"] <= 40)


def check(label, ok, detail):
    print(("ok   " if ok else "DIFF ") + label + " " + json.dumps(detail, separators=(",", ":")))
    if not ok:
        problems.append(label)


with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    page = browser.new_page(viewport={"width": 1960, "height": 1300})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.goto(base + "/stage.html")
    page.wait_for_function("window.ready", timeout=60000)

    def set_case(case):
        page.evaluate("c => harness.set(c)", case)

    # Edge reads a picture that it has just decoded a little differently the first time (both old and new)
    set_case({"camera": "home"})

    cameras = ["home", "turned", "near", "high", "slid", "side"]
    cases = [{"camera": c} for c in cameras]
    cases += [{"camera": c, "texture": False} for c in cameras]
    cases += [{"camera": c, "net": True} for c in cameras]
    cases += [{"camera": "home", "look": "turned"}, {"camera": "near", "look": "high", "net": True}]
    cases += [{"camera": c, "room": r} for r in ("geo", "set", "open") for c in ("home", "turned", "slid")]
    cases += [{"studio": s} for s in ("body", "face", "single")]
    for case in cases:
        set_case(case)
        d = page.evaluate("harness.diff()")
        check("view " + json.dumps(case), same(d) and d["colours"] > 3, d)
        if case.get("studio") in ("body", "face"):
            d = page.evaluate("harness.six()")
            check("turntable " + case["studio"], same(d), d)
        if "studio" in case:
            d = page.evaluate("harness.studioExports()")
            check("studio pose " + case["studio"], same(d["pose"]) and d["rows"][0] == d["rows"][1], d)

    for camera in cameras:
        for texture in (True, False):
            set_case({"camera": camera, "texture": texture})
            out = page.evaluate("harness.exports()")
            label = f"export {camera} texture={texture}"
            check(label + " cast", out["cast"]["old"] == out["cast"]["new"], out["cast"]["new"])
            for name in ("poses", "map", "spots", "view", "net"):
                check(label + " " + name, same(out[name]), out[name])
            check(label + " joints", out["joints"]["equal"], out["joints"])
            check(label + " floor", out["floor"]["old"] == out["floor"]["new"], out["floor"]["new"])

    # gestures: the same moves of the mouse on the old and on the new canvas
    set_case({"camera": "home"})

    def box(which):
        selector = "canvas[data-cam3]" if which == "old" else "#new"
        return page.locator(selector).bounding_box()

    def compare(label, pixels=True):
        page.wait_for_timeout(120)
        state = page.evaluate("harness.state()")
        bad = {k: [v["old"], v["new"]] for k, v in state.items() if not v["equal"]}
        d = page.evaluate("harness.diff()")
        for _ in range(3):
            if not pixels or same(d):
                break
            print(f"     {label}: {d['pixels']} pixels up to {d['max']} apart, drawing both again")
            page.evaluate("harness.redraw()")
            d = page.evaluate("harness.diff()")
        check(label, not bad and (not pixels or same(d)), bad or {"pixels": d["pixels"], "max": d["max"], "look": state["look"]["new"], "sel": state["sel"]["new"]})
        return state

    def drag(label, start, dx, dy, shift=False):
        """start: a point of the view in canvas pixels, the same on both sides"""
        for which in ("old", "new"):
            b = box(which)
            k = b["width"] / 960
            x, y = b["x"] + start[0] * k, b["y"] + start[1] * k
            if shift:
                page.keyboard.down("Shift")
            page.mouse.move(x, y)
            page.mouse.down()
            for step in range(1, 9):
                page.mouse.move(x + dx * step / 8, y + dy * step / 8)
            page.mouse.up()
            if shift:
                page.keyboard.up("Shift")
        return compare(label)

    def where(what, name):
        return page.evaluate("([w, n]) => harness.target(w, n)", [what, name])

    start = page.evaluate("harness.state()")["who"]["new"]
    drag("click Mara selects", where("spot", "Mara"), 1, 1)
    drag("drag Mara on the floor", where("spot", "Mara"), -110, 25)
    for grip, dx, dy in [("Right hand", 40, -70), ("Left foot", 30, -20), ("Head", 60, 25), ("Hips", -10, 45), ("Chest", 35, 5), ("Left elbow", -30, -30)]:
        drag("pull " + grip, where("grip", grip), dx, dy)
    drag("drag the crate", where("spot", "Crate"), 90, -20)
    drag("orbit", (60, 40), 140, 50)
    drag("click Mara while looking", where("spot", "Mara"), 1, 1)
    drag("pull a grip while looking", where("grip", "Right hand"), -30, 60)
    drag("drag Ben while looking", where("spot", "Ben"), -60, 30)
    drag("shift pan", (60, 40), 90, 60, shift=True)
    for which in ("old", "new"):
        b = box(which)
        page.mouse.move(b["x"] + 100, b["y"] + 100)
        for delta in (-100, -100, 240):
            page.mouse.wheel(0, delta)
    page.wait_for_timeout(500)
    compare("wheel")
    page.evaluate("harness.actions.back()")
    compare("back to camera after wheel")
    state = drag("click Mara again", where("spot", "Mara"), 1, 1)
    check("Mara is selected for the buttons", state["sel"]["new"] == "Mara", state["sel"]["new"])
    for name, call in [("turn right", "harness.actions.turn(45)"), ("turn left", "harness.actions.turn(-45)"), ("look here", "harness.actions.aim()"), ("put camera here", "harness.actions.put()"), ("reset camera", "harness.actions.reset()")]:
        page.evaluate(call)
        compare(name)
    drag("orbit again", (60, 40), -200, -30)
    page.evaluate("harness.actions.back()")
    compare("back to camera")
    for n in range(1, 13):
        page.keyboard.press("Control+z")
        state = compare(f"ctrl+z {n}")
    check("ctrl+z goes back to the start", state["who"]["new"] == start, {"changes": page.evaluate("harness.changes()")})
    drag("click the empty view", (60, 40), 1, 1)

    set_case({"studio": "body"})
    drag("studio: pull a hand", where("grip", "Right hand"), 40, -60)
    page.wait_for_timeout(100)
    d = page.evaluate("harness.six()")
    for _ in range(5):
        if same(d):
            break
        print(f"     turntable after pull: {d['pixels']} pixels up to {d['max']} apart, drawing both again")
        page.evaluate("harness.redraw()")
        d = page.evaluate("harness.six()")
    check("studio turntable after pull", same(d), d)

    set_case({"camera": "turned"})
    r = page.evaluate("harness.react()")
    check("react view", same(r["drawn"]) and r["figures"] == 1 and r["left"] == 0, r)

    if shot:
        set_case({"camera": "home", "net": False})
        page.screenshot(path=shot, clip={"x": 0, "y": 0, "width": 1960, "height": 620})
    check("no errors on the page", not errors, errors[:5])
    browser.close()

print(f"{len(problems)} differences")
sys.exit(1 if problems else 0)
