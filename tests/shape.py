"""Compares workflows by their shape: ids do not count, pictures, sounds and clips are compared by their file, and the Load and Save nodes are not in the node."""

LOADS = {"LoadImage": "image", "LoadVideo": "file", "LoadAudio": "audio"}


def canon(g, end):
    """The workflow without its ids: parts numbered in the order in which they are reached from the end, and every loaded file by its name."""
    order, parts = {}, []

    def walk(link):
        name, slot = link
        if name.startswith("load:"):
            return ["load", name[5:]]
        part = g[name]
        if part["class_type"] in LOADS:
            return ["load", part["inputs"][LOADS[part["class_type"]]]]
        if name not in order:
            order[name] = len(parts)
            parts.append(None)
            parts[order[name]] = [part["class_type"], {k: walk(v) if isinstance(v, list) else v for k, v in sorted(part["inputs"].items())}]
        return [order[name], slot]

    return [walk(end), parts]


def same(new, old, have_end=None):
    """new: (workflow, end) of the node. old: a golden workflow. Every part inside the node is used."""
    g, end = new
    assert canon(g, end) == canon(old, have_end or old["save"]["inputs"]["images"])
    reached = set()
    todo = [end]
    while todo:
        name = todo.pop()[0]
        if name in g and name not in reached:
            reached.add(name)
            todo += [v for v in g[name]["inputs"].values() if isinstance(v, list)]
    assert reached == set(g), "no part is left over"


