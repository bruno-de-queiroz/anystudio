"""A stand-in for ComfyUI. It has the same addresses and answers in the same way, but every picture and clip is a flat colour, so no models or graphics card are needed."""
import asyncio
import importlib.util
import itertools
import json
import os
import sys
import tempfile
import threading
import types

from aiohttp import web

import made

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = tempfile.mkdtemp(prefix="anystudio-tests-")
INPUT, OUTPUT = os.path.join(BASE, "input"), os.path.join(BASE, "output")
HOST = """<!doctype html><title>ComfyUI stand-in</title><body><div data-testid="linear-center-panel" style="position:absolute;inset:40px 0 0 0"></div>
<script type="module" src="/extensions/comfyui-anystudio/anystudio.js"></script>"""
APP = """export const app = { graph: { nodes: [], setDirtyCanvas() {} }, registerExtension(x) { this.extension = x } }; window.comfy = app"""


def broken(graph):
    """Links to parts that are not in the workflow. ComfyUI would refuse such a workflow."""
    links = [(name, key, v) for name, n in graph.items() for key, v in n["inputs"].items() if isinstance(v, list)]
    return [link for link in links if len(link[2]) != 2 or link[2][0] not in graph]


class Comfy:
    """Records every job it gets. fail: the next job ends with this message. hold: jobs stay in the queue."""

    def __init__(self):
        self.numbers, self.sockets = itertools.count(1), []
        self.reset()

    def reset(self):
        self.jobs, self.history, self.waiting, self.stopped, self.fail, self.hold, self.models, self.told = [], {}, [], [], "", False, None, []

    def get_history(self, prompt_id):
        return {prompt_id: self.history[prompt_id]} if prompt_id in self.history else {}

    def made(self, kind):
        """The jobs that made a picture, clip or scene."""
        return [g for g in self.jobs if {"picture": "SaveImage", "clip": "SaveVideo", "scene": "AnyStudioFound"}[kind] in [n["class_type"] for n in g.values()]]

    def inside(self, graph):
        """The workflow as ComfyUI runs it: with every AnyStudio Picture and Clip node replaced by the parts it builds."""
        out, ends = dict(graph), {}
        for name, part in graph.items():
            if part["class_type"] in ("AnyStudioPicture", "AnyStudioClip"):
                del out[name]
                built = getattr(sys.modules["anystudio"], part["class_type"])().make(name, **{**part["inputs"], "made": "The walls are teal, wood. The floor is oak." if "made" in part["inputs"] else "", **({"things": "a green sofa"} if "things" in part["inputs"] else {})})
                out |= built["expand"]
                ends[name] = built["result"]
        link = lambda v: ends[v[0]][v[1]] if isinstance(v, list) and len(v) == 2 and v[0] in ends else v
        return {name: {**part, "inputs": {k: link(v) for k, v in part["inputs"].items()}} for name, part in out.items()}

    def run(self, id, graph):
        n = next(self.numbers)
        if self.fail:
            text, self.fail = self.fail, ""
            self.history[id] = {"outputs": {}, "status": {"status_str": "error", "messages": [["execution_error", {"exception_message": text}]]}}
            return
        try:
            assert not broken(self.inside(graph))
        except ValueError as e:  # the node says what is wrong, as ComfyUI would pass it on
            self.history[id] = {"outputs": {}, "status": {"status_str": "error", "messages": [["execution_error", {"exception_message": str(e)}]]}}
            return
        outputs = {}
        for name, part in graph.items():
            kind, inputs = part["class_type"], part["inputs"]
            if kind in ("SaveImage", "SaveVideo"):
                folder, stem = os.path.split(inputs["filename_prefix"])
                file = f"{stem}_{n:05}_." + ("png" if kind == "SaveImage" else "mp4")
                os.makedirs(os.path.join(OUTPUT, folder), exist_ok=True)
                full, color = os.path.join(OUTPUT, folder, file), (40 + n * 37 % 200, 60 + n * 53 % 180, 90)
                if kind == "SaveImage":
                    with open(full, "wb") as f:
                        f.write(made.png(color))
                else:
                    seconds = next(n["inputs"]["length"] for n in self.inside(graph).values() if "ToVideo" in n["class_type"]) / 24
                    made.clip(full, seconds, color)
                outputs[name] = {"images": [{"filename": file, "subfolder": folder, "type": "output"}]}
            if kind == "AnyStudioFound":
                pack = sys.modules["anystudio"]
                outputs[name] = pack.AnyStudioFound().found(made.ANSWER, *made.seen(pack.look.JOINTS))["ui"]
            if kind == "AnyStudioDepth":
                pack = sys.modules["anystudio"]
                outputs[name] = pack.AnyStudioDepth().measure(made.seen(pack.look.JOINTS)[1], inputs["cam"], inputs["turn"])["ui"]
        self.history[id] = {"outputs": outputs, "status": {"status_str": "success", "messages": []}}


comfy = Comfy()


def names(folder):
    return comfy.models if comfy.models is not None else list(sys.modules["anystudio"].graphs.MODELS.values())


def stand_ins():
    """The modules of ComfyUI that the pack imports."""
    def module(name, **parts):
        sys.modules[name] = types.ModuleType(name)
        vars(sys.modules[name]).update(parts)

    module("folder_paths", get_input_directory=lambda: INPUT, get_output_directory=lambda: OUTPUT, get_filename_list=names)
    server = types.SimpleNamespace(instance=types.SimpleNamespace(routes=web.RouteTableDef(), prompt_queue=comfy, send_sync=lambda *message: comfy.told.append(message)))
    module("server", PromptServer=server)
    module("comfy_execution")
    module("comfy_execution.progress", get_progress_state=lambda: types.SimpleNamespace(prompt_id="job", client_id="me"))
    module("nodes", NODE_CLASS_MAPPINGS=dict.fromkeys(["TextEncodeQwenImage21", "Flux3PDDLoader", "PH3ImageConditioning", "MiniMaxH3ImageConditioning"]))
    module("comfy_api")
    module("comfy_api.latest", InputImpl=types.SimpleNamespace(VideoFromFile=lambda path: ("video", path)))


def load():
    """Import the pack the way ComfyUI does: from its folder, whatever that folder is called."""
    if "anystudio" not in sys.modules:
        os.makedirs(INPUT, exist_ok=True)
        os.makedirs(OUTPUT, exist_ok=True)
        stand_ins()
        spec = importlib.util.spec_from_file_location("anystudio", os.path.join(ROOT, "__init__.py"), submodule_search_locations=[ROOT])
        sys.modules["anystudio"] = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(sys.modules["anystudio"])
    return sys.modules["anystudio"]


async def prompt(request):
    graph = (await request.json())["prompt"]
    if broken(graph):
        return web.json_response({"error": {"message": f"Bad links: {broken(graph)}"}}, status=400)
    id = f"job-{next(comfy.numbers)}"
    comfy.jobs.append(graph)
    if comfy.hold:
        comfy.waiting.append(id)
    else:
        for ws in comfy.sockets:
            await ws.send_json({"type": "progress", "data": {"prompt_id": id, "node": "sample", "value": 1, "max": 2}})
        await asyncio.to_thread(comfy.run, id, graph)
    return web.json_response({"prompt_id": id})


async def history(request):
    return web.json_response(comfy.get_history(request.match_info["id"]))


async def queue(request):
    if request.method == "POST":
        gone = (await request.json())["delete"]
        comfy.stopped += gone
        comfy.waiting = [w for w in comfy.waiting if w not in gone]
    return web.json_response({"queue_running": [], "queue_pending": [[0, w] for w in comfy.waiting]})


async def socket(request):
    ws = web.WebSocketResponse()
    await ws.prepare(request)
    comfy.sockets.append(ws)
    try:
        async for _ in ws:
            pass
    finally:
        comfy.sockets.remove(ws)
    return ws


async def view(request):
    q = request.query
    return web.FileResponse(os.path.join(OUTPUT, q["subfolder"], q["filename"]))


def text(body, kind):
    async def answer(request):
        return web.Response(text=body, content_type=kind)
    return answer


async def nothing(request):
    return web.json_response({})


LOOP = []


def on_server(work):
    """Does this between two requests: Windows refuses to read a file while the server replaces it."""
    async def turn():
        return work()
    return asyncio.run_coroutine_threadsafe(turn(), LOOP[-1]).result(10)


def start():
    """Serve the pack and the stand-in from a thread. Gives the address and a function that stops it."""
    load()
    app = web.Application(client_max_size=64 * 2 ** 20)
    app.add_routes(sys.modules["server"].PromptServer.instance.routes)
    app.add_routes([web.post("/prompt", prompt), web.get("/history/{id}", history), web.get("/queue", queue), web.post("/queue", queue), web.post("/interrupt", nothing),
                    web.get("/ws", socket), web.get("/view", view), web.get("/", text(HOST, "text/html")), web.get("/scripts/app.js", text(APP, "text/javascript")),
                    web.static("/extensions/comfyui-anystudio", os.path.join(ROOT, "web"))])
    loop, ready, port, runners = asyncio.new_event_loop(), threading.Event(), [], []

    async def serve():
        runner = web.AppRunner(app, shutdown_timeout=.1)
        await runner.setup()
        runners.append(runner)
        site = web.TCPSite(runner, "127.0.0.1", 0)
        await site.start()
        port.append(site._server.sockets[0].getsockname()[1])
        ready.set()

    def run():
        asyncio.set_event_loop(loop)
        loop.run_until_complete(serve())
        loop.run_forever()

    LOOP.append(loop)
    thread = threading.Thread(target=run, daemon=True)
    thread.start()
    if not ready.wait(20):
        raise RuntimeError("The stand-in for ComfyUI did not start")

    def stop():
        asyncio.run_coroutine_threadsafe(runners[0].cleanup(), loop).result(10)
        loop.call_soon_threadsafe(loop.stop)
        thread.join(5)
    return f"http://127.0.0.1:{port[0]}", stop
