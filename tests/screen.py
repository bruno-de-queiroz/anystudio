"""The app in a real browser, and how much of its JavaScript the tests ran."""
import contextlib
import io
import os
import re
import tempfile
from urllib.parse import urlparse

from comfy import ROOT

HERE = os.path.dirname(os.path.abspath(__file__))
FILES = ["app/app.js", "app/engine.js", "app/flow.js", "app/plan.js", "app/rooms.js", "app/poses.js", "app/stage.js", "web/anystudio.js"]
PLACES = {"app": "/anystudio/app/", "web": "/extensions/comfyui-anystudio/"}
ran = {}  # file: one flag for each character


@contextlib.contextmanager
def browser():
    """Chrome or Edge, because the app plays H.264 clips and plain Chromium can't. Nothing has to be downloaded."""
    from playwright.sync_api import Error, sync_playwright
    with sync_playwright() as p:
        want = os.environ.get("ANYSTUDIO_BROWSER")
        for name in [want] if want else ["chrome", "msedge"]:
            try:
                b = p.chromium.launch(channel=name)
                break
            except Error as e:
                problem = e
        else:
            raise RuntimeError(f"The app tests need Google Chrome or Microsoft Edge. {problem}")
        yield b
        b.close()


class Pair:
    def __init__(self, old, new):
        self.old, self.new = old, new

    def frame(self, id):
        self.old.locator(f'#scenes [data-pk=frame][data-id="{id}"]').first.click()
        self.new.evaluate("h => location.hash = h", f"#/frame/{id}")
        self.new.wait_for_selector(f"[data-frame='{id}']")

    def shot(self, name):
        from PIL import Image
        folder = os.environ.get("ANYSTUDIO_SHOTS") or os.path.join(tempfile.gettempdir(), "anystudio-shots")
        os.makedirs(folder, exist_ok=True)
        pictures = []
        for page in (self.old, self.new):
            page.mouse.move(0, 0)
            page.wait_for_timeout(250)
            pictures.append(Image.open(io.BytesIO(page.screenshot())))
        out = Image.new("RGB", (pictures[0].width + pictures[1].width + 8, pictures[0].height), "red")
        out.paste(pictures[0], (0, 0))
        out.paste(pictures[1], (pictures[0].width + 8, 0))
        path = os.path.join(folder, f"{name}.png")
        out.save(path)
        return path


class Studio:
    def __init__(self, browser, address, new_film):
        self.browser, self.address, self.new_film, self.pages, self.errors = browser, address, new_film, [], []

    def page(self, path, width=1400, height=950):
        page = self.browser.new_context(viewport={"width": width, "height": height}).new_page()
        page.set_default_timeout(10000)
        page.on("pageerror", lambda e: self.errors.append(str(e)))
        # the app asks for a job's result once a second; here the results are there at once
        page.add_init_script("{const wait=setTimeout;window.setTimeout=(f,ms,...a)=>wait(f,ms==1000?20:ms,...a)}")
        watch = page.context.new_cdp_session(page)
        watch.send("Profiler.enable")
        watch.send("Profiler.startPreciseCoverage", {"callCount": False, "detailed": True})
        self.pages.append((page, watch))
        page.goto(self.address + path)
        return page

    def open(self, data=None, files=(), **size):
        """Make a film and open it. Gives the page and the film's id."""
        id = self.new_film(data, files)
        page = self.page(f"/anystudio/app/old.html?film={id}", **size)
        page.wait_for_function("id => PID == id", arg=id)
        return page, id

    def open_next(self, data=None, files=(), hash="", **size):
        """Make a film and open it in the new app. Gives the page and the film's id."""
        id = self.new_film(data, files)
        page = self.page(f"/anystudio/app/index.html?film={id}{hash}", **size)
        page.wait_for_selector("[data-column=timeline]")
        return page, id

    def both(self, data, files=(), frame=None, width=1600, height=900):
        # a film each: the old page cannot read what the app saves
        old, _ = self.open(data, files, width=width, height=height)
        new, _ = self.open_next(data, files, width=width, height=height)
        pair = Pair(old, new)
        if frame is not None:
            pair.frame(frame)
        return pair

    def close(self):
        for page, watch in self.pages:
            with contextlib.suppress(Exception):
                count(watch.send("Profiler.takePreciseCoverage")["result"])
            page.context.close()
        assert not self.errors, self.errors


def count(result):
    for script in result:
        path = urlparse(script["url"]).path
        name = next((f for f in FILES if path == PLACES[f.split("/")[0]] + f.split("/")[1]), None)
        if not name:
            continue
        size = 1 + max(r["endOffset"] for f in script["functions"] for r in f["ranges"])
        now = bytearray(size)
        # the inner ranges come after the outer ones and correct them
        for r in sorted((r for f in script["functions"] for r in f["ranges"]), key=lambda r: (r["startOffset"], -r["endOffset"])):
            now[r["startOffset"]:r["endOffset"]] = bytes([r["count"] > 0]) * (r["endOffset"] - r["startOffset"])
        old = ran.setdefault(name, bytearray(size))
        ran[name] = bytearray(a | b for a, b in zip(old, now))


def report():
    """A table in the terminal, and on the page of the GitHub check. False when less than ANYSTUDIO_JS_MIN percent ran."""
    if not ran:
        return True
    rows, all_ran, all_code = [], 0, 0
    for name in FILES:
        with open(os.path.join(ROOT, name), encoding="utf8", newline="") as f:
            code = f.read()
        # the browser counts in UTF-16 units; comments and spaces are left out
        units = [c for ch in code for c in (ch, "")[:1 + (ord(ch) > 0xFFFF)]]
        skip = bytearray(len(units))
        for m in re.finditer(r"/\*.*?\*/", code, re.S):
            skip[m.start():m.end()] = b"\1" * (m.end() - m.start())
        flags = ran.get(name, b"")
        real = [i for i, c in enumerate(units) if c.strip() and not skip[i]]
        done = sum(i < len(flags) and flags[i] for i in real)
        rows.append((name, 100 * done / len(real)))
        all_ran, all_code = all_ran + done, all_code + len(real)
    total = 100 * all_ran / all_code
    rows.append(("All JavaScript", total))
    print("\n\nJavaScript that ran\n" + "\n".join(f"{n:20}{p:5.0f}%" for n, p in rows))
    page = os.environ.get("GITHUB_STEP_SUMMARY")
    if page:
        with open(page, "a", encoding="utf8") as f:
            f.write("| JavaScript | Ran in the tests |\n|---|---|\n" + "".join(f"| {n} | {p:.0f}% |\n" for n, p in rows) + "\n")
    least = float(os.environ.get("ANYSTUDIO_JS_MIN") or 0)
    if total < least:
        print(f"Only {total:.0f}% of the JavaScript ran. At least {least:.0f}% is wanted.")
    return total >= least
