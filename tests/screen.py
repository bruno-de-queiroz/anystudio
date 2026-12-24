"""The app in a real browser."""
import contextlib
import os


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


class Studio:
    def __init__(self, browser, address, new_film):
        self.browser, self.address, self.new_film, self.pages, self.errors = browser, address, new_film, [], []

    def page(self, path, width=1400, height=950):
        page = self.browser.new_context(viewport={"width": width, "height": height}).new_page()
        page.set_default_timeout(10000)
        page.on("pageerror", lambda e: self.errors.append(str(e)))
        # the app asks for a job's result once a second; here the results are there at once
        page.add_init_script("{const wait=setTimeout;window.setTimeout=(f,ms,...a)=>wait(f,ms==1000?20:ms,...a)}")
        self.pages.append(page)
        page.goto(self.address + path)
        return page

    def open(self, data=None, files=(), hash="", **size):
        """Make a film and open it. Gives the page and the film's id."""
        id = self.new_film(data, files)
        page = self.page(f"/anystudio/app/index.html?film={id}{hash}", **size)
        page.wait_for_selector("[data-column=timeline]")
        return page, id

    def close(self):
        for page in self.pages:
            page.context.close()
        assert not self.errors, self.errors
