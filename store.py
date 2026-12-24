"""Projects on disk: input/storyboard/<project>/ with project.json and one folder per asset."""
import json
import os
import re
import shutil
import tempfile
import time

IMAGES = {".png", ".jpg", ".jpeg", ".webp"}
SOUNDS = {".wav", ".mp3", ".flac", ".ogg", ".m4a"}
VIDEOS = {".mp4", ".webm"}
TOP = {"characters", "backgrounds", "props", "styles", "light", "sounds", "maps", "other", "frames", "clips", "camera"}


class Refused(Exception):
    def __init__(self, text, status=400):
        super().__init__(text)
        self.status = status


def slug(text, fallback="untitled"):
    return re.sub(r"[^a-z0-9]+", "-", str(text).lower()).strip("-")[:60] or fallback


class Store:
    def __init__(self, root):
        self.root = os.path.realpath(root)
        self.deleted = set()  # an open page still shows the old picture under a deleted name, so it is not given out again

    def home(self, project, must_exist=True):
        if project != slug(project):
            raise Refused("Unknown project")
        path = os.path.join(self.root, project)
        if must_exist and not os.path.isfile(os.path.join(path, "project.json")):
            raise Refused("This project does not exist", 404)
        return path

    def path(self, project, relative):
        """A file inside the project. Anything that points outside is refused."""
        home = os.path.realpath(self.home(project))
        full = os.path.realpath(os.path.join(home, relative))
        if os.path.commonpath([home, full]) != home or full == home:
            raise Refused("That file is outside the project")
        return full

    def projects(self):
        out = []
        for name in os.listdir(self.root) if os.path.isdir(self.root) else []:
            file = os.path.join(self.root, name, "project.json")
            if name == slug(name) and os.path.isfile(file):
                try:
                    with open(file, encoding="utf8") as f:
                        title = json.load(f).get("name") or name
                except (OSError, ValueError):
                    title = name
                out.append({"id": name, "name": title, "changed": os.path.getmtime(file)})
        return sorted(out, key=lambda p: -p["changed"])

    def create(self, name, data=None):
        name = str(name).strip()[:80]
        if not name:
            raise Refused("Give the film a name")
        base = project = slug(name)
        n = 2
        while os.path.exists(os.path.join(self.root, project, "project.json")):
            project = f"{base}-{n}"
            n += 1
        os.makedirs(os.path.join(self.root, project), exist_ok=True)
        self._write(project, {**(data or {}), "name": name, "rev": 1})
        return project

    def load(self, project):
        with open(os.path.join(self.home(project), "project.json"), encoding="utf8") as f:
            return json.load(f)

    def save(self, project, data):
        """rev guards against two open windows overwriting each other."""
        if not isinstance(data, dict) or not isinstance(data.get("frames"), list):
            raise Refused("This is not a storyboard project")
        stored = self.load(project)
        now = stored.get("rev", 0)
        if data.get("rev") != now:
            raise Refused("This film was changed in another window", 409)
        data["rev"] = now + 1
        file = os.path.join(self.home(project), "project.json")
        shutil.copyfile(file, file + ".bak")
        # .bak is gone after the next save, and the old interface can't read format 2: keep the last file it could
        before = os.path.join(self.home(project), "project-v1.json")
        if data.get("v") == 2 and stored.get("v") != 2 and not os.path.exists(before):
            shutil.copyfile(file, before)
        self._write(project, data)
        return data["rev"]

    def _write(self, project, data):
        home = os.path.join(self.root, project)
        fd, tmp = tempfile.mkstemp(dir=home, suffix=".tmp")
        try:
            with os.fdopen(fd, "w", encoding="utf8") as f:
                json.dump(data, f, ensure_ascii=False, indent=1)
            os.replace(tmp, os.path.join(home, "project.json"))
        finally:
            if os.path.exists(tmp):
                os.remove(tmp)

    def target(self, project, folder, name, allowed):
        """A free file name in one of the project's folders. Nothing is ever overwritten."""
        parts = [slug(p) for p in str(folder).split("/") if p]
        if not parts or parts[0] not in TOP or len(parts) > 2:
            raise Refused("Unknown folder")
        stem, ext = os.path.splitext(name)
        ext = ext.lower()
        if ext not in allowed:
            raise Refused("This kind of file can't be used here")
        relative = "/".join(parts)
        full = self.path(project, relative)
        os.makedirs(full, exist_ok=True)
        stem, n = slug(stem, "file"), 1
        while os.path.exists(path := os.path.join(full, (file := f"{stem}{'' if n == 1 else f'-{n}'}{ext}"))) or path in self.deleted:
            n += 1
        return path, f"{relative}/{file}"

    def make_folder(self, project, folder):
        parts = [slug(p) for p in str(folder).split("/") if p]
        if len(parts) != 2 or parts[0] not in TOP:
            raise Refused("Unknown folder")
        os.makedirs(self.path(project, "/".join(parts)), exist_ok=True)

    def move(self, project, source, folder):
        """Move an asset to another folder of the same project."""
        old = self.path(project, source)
        if source.split("/")[0] not in TOP or not os.path.isfile(old):
            raise Refused("That file is missing from the project folder", 404)
        if os.path.dirname(source) == "/".join(slug(p) for p in folder.split("/")):
            return source
        full, relative = self.target(project, folder, os.path.basename(old), IMAGES | SOUNDS)
        os.replace(old, full)
        return relative

    def adopt(self, project, source, folder, name, allowed):
        """Copy a finished result from ComfyUI's output into the project."""
        full, relative = self.target(project, folder, name + os.path.splitext(source)[1], allowed)
        shutil.copyfile(source, full)
        return relative

    def clips(self, project):
        """Every rendered clip and preview in the project, with its size."""
        folder = self.path(project, "clips")
        if not os.path.isdir(folder):
            return []
        return [{"file": f"clips/{e.name}", "size": e.stat().st_size} for e in os.scandir(folder) if e.is_file() and e.name.endswith(".mp4")]

    def delete_clips(self, project, files):
        """Delete rendered clips. Nothing outside the clips folder can be named."""
        have = {c["file"] for c in self.clips(project)}
        for name in files:
            if name in have:
                self._delete(self.path(project, name))

    def _delete(self, path):
        os.remove(path)
        self.deleted.add(path)

    def delete_files(self, project, files):
        """Delete pictures and sounds of an asset, and its folder when nothing is left in it. Clips and everything else are refused."""
        home = os.path.realpath(self.home(project))
        paths = [self.path(project, name) for name in files]
        for name, path in zip(files, paths):
            if os.path.splitext(name)[1].lower() not in IMAGES | SOUNDS or os.path.relpath(os.path.realpath(path), home).split(os.sep)[0] in ("..", "clips"):
                raise Refused("Only pictures and sounds of this film can be deleted here")
        for path in paths:
            if os.path.isfile(path):
                self._delete(path)
            folder = os.path.dirname(path)
            if os.path.isdir(folder) and os.path.dirname(os.path.realpath(folder)) != home and os.path.realpath(folder) != home and not os.listdir(folder):
                os.rmdir(folder)

    def folders(self, project, films):
        """The film's own folder and, when there is one, the folder of its finished films. Links to other places are refused."""
        out = [self.home(project)]
        if os.path.isdir(os.path.join(films, project)):
            out.append(os.path.join(films, project))
        for full in out:
            if os.path.normcase(os.path.realpath(full)) != os.path.normcase(os.path.join(os.path.realpath(os.path.dirname(full)), project)):
                raise Refused("This film's folder is a link to another place, so it can't be deleted here")
        return out

    def contents(self, project, films):
        """What deleting the film would take away."""
        count = {"assets": 0, "clips": 0, "films": 0, "size": 0}
        for n, folder in enumerate(self.folders(project, films)):
            for at, _, files in os.walk(folder):
                for name in files:
                    kind = os.path.splitext(name)[1].lower()
                    count["size"] += os.path.getsize(os.path.join(at, name))
                    if n and re.fullmatch(re.escape(project) + r"-\d{8}-\d{6}\.mp4", name):
                        count["films"] += 1
                    elif not n and kind in VIDEOS:
                        count["clips"] += 1
                    elif not n and kind in IMAGES | SOUNDS and os.path.relpath(at, folder).split(os.sep)[0] not in ("camera", "grids"):
                        count["assets"] += 1
        return count

    def remove(self, project, films):
        """Delete a film with everything in it. All of it is set aside first, so a file in use stops this before anything is gone."""
        aside = []
        try:
            for folder in self.folders(project, films):
                away = os.path.join(os.path.dirname(folder), f".deleted-{project}-{time.time_ns()}")
                os.rename(folder, away)
                aside.append((folder, away))
        except OSError as e:
            for folder, away in aside:
                os.rename(away, folder)
            raise Refused("A file of this film is in use, so nothing was deleted. Close it and try again.", 409) from e
        for _, away in aside:
            shutil.rmtree(away, ignore_errors=True)


def stamp():
    return time.strftime("%Y%m%d-%H%M%S")
