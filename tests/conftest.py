import json
import os
import shutil
import sys
import urllib.error
import urllib.request

import pytest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import comfy as stand_in  # noqa: E402
import made  # noqa: E402
import screen  # noqa: E402


@pytest.fixture(scope="session")
def pack():
    return stand_in.load()


@pytest.fixture(scope="session")
def address(pack):
    url, stop = stand_in.start()
    yield url
    stop()
    shutil.rmtree(stand_in.BASE, ignore_errors=True)


@pytest.fixture
def comfy():
    stand_in.comfy.reset()
    return stand_in.comfy


@pytest.fixture
def call(address):
    """call(path, body) -> (status, answer). A dict is sent as JSON, bytes as they are."""
    def ask(path, body=None, method=None):
        data = body if body is None or isinstance(body, bytes) else json.dumps(body).encode()
        try:
            with urllib.request.urlopen(urllib.request.Request(address + path, data, method=method), timeout=30) as r:
                status, raw = r.status, r.read()
        except urllib.error.HTTPError as e:
            status, raw = e.code, e.read()
        try:
            return status, json.loads(raw)
        except ValueError:
            return status, raw
    return ask


@pytest.fixture
def new_film(pack):
    """new_film(data, files) -> the film's id. files: {name in the project: bytes}"""
    made_here = []

    def new(data=None, files=(), name="Test film"):
        id = pack.store.create(name, data or made.film())
        made_here.append(id)
        for file, content in dict(files).items():
            full = pack.store.path(id, file)
            os.makedirs(os.path.dirname(full), exist_ok=True)
            with open(full, "wb") as f:
                f.write(content)
        return id
    yield new
    for id in made_here:
        shutil.rmtree(os.path.join(stand_in.INPUT, "storyboard", id), ignore_errors=True)
        shutil.rmtree(os.path.join(stand_in.OUTPUT, "storyboard", id), ignore_errors=True)


@pytest.fixture(scope="session")
def browser():
    with screen.browser() as b:
        yield b


@pytest.fixture
def studio(browser, address, comfy, new_film):
    """The app in a real browser."""
    s = screen.Studio(browser, address, new_film)
    yield s
    s.close()


@pytest.fixture
def next_app(studio):
    """next_app(data, files, hash) -> the app (index.html) with that film open, and the film's id."""
    return studio.open_next


@pytest.fixture
def both(studio):
    return studio.both


def pytest_sessionfinish(session):
    if not screen.report() and not session.exitstatus:
        session.exitstatus = 1
