"""Drags a joint in the camera tab and checks: one step for the film, no component drawn during the drag,
Ctrl+Z brings the figure back.

Start a dev server in ui/ (npx vite --port 5199), then:
    python scripts/check-frame-stage.py http://localhost:5199 [screenshot.png]
"""
import sys

from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5199"
shot = sys.argv[2] if len(sys.argv) > 2 else None
problems = []


def check(label, ok):
    print(("ok   " if ok else "FAIL ") + label)
    if not ok:
        problems.append(label)


with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    page = browser.new_page(viewport={"width": 1600, "height": 1100})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.goto(base + "/dev/stage.html")
    page.wait_for_function("window.harness && document.querySelector('canvas[aria-label=\"Camera view\"]')", timeout=60000)
    page.wait_for_timeout(1500)  # the pictures of the room arrive

    before = page.evaluate("harness.figure()")
    check("no step before the drag", page.evaluate("harness.step()") is None)
    at = page.evaluate("harness.hand()")
    page.mouse.move(at["x"], at["y"])
    page.mouse.down()
    page.wait_for_timeout(200)
    drawn = page.evaluate("harness.drawings()")
    for i in range(1, 13):
        page.mouse.move(at["x"] - 6 * i, at["y"] - 8 * i)
        page.wait_for_timeout(16)
    check("no component is drawn during the drag", page.evaluate("harness.drawings()") == drawn)
    check("the film is as before while dragging", page.evaluate("harness.figure()") == before)
    page.mouse.up()
    page.wait_for_timeout(200)
    after = page.evaluate("harness.figure()")
    check("the joint moved", after != before and '"j":' in after)
    check("the step is the move of a figure", page.evaluate("harness.step()") == "Move figure")
    check("it is the only step", page.evaluate("harness.onlyOneStep()"))
    page.wait_for_timeout(200)
    if shot:
        page.screenshot(path=shot)
    page.keyboard.press("Control+z")
    page.wait_for_timeout(300)
    check("Ctrl+Z brings the figure back", page.evaluate("harness.figure()") == before)
    check("no errors", not errors)
    for e in errors[:5]:
        print("     " + e)
    browser.close()

sys.exit(1 if problems else 0)
