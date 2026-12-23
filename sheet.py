"""Reference grids for MiniMax H3: up to four pictures on one sheet, with a number above each, never on it."""
import hashlib
import os

from PIL import Image, ImageDraw, ImageFont, ImageOps

CELLS, HIGH, GAP, STRIP = 4, 768, 24, 72


def name(files):
    """The same pictures give the same sheet; a changed file gives a new one."""
    seen = [(f, os.path.getsize(f), os.stat(f).st_mtime_ns) for f in files]
    return hashlib.sha256(repr(seen).encode()).hexdigest()[:20]


def draw(files, target):
    """Three pictures in one row; four in two rows, or each would get too small."""
    cells = []
    for file in files:
        with Image.open(file) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
            cells.append(im.resize((max(1, round(im.width * HIGH / im.height)), HIGH), Image.LANCZOS))
    rows = [cells] if len(cells) < 4 else [cells[:2], cells[2:]]
    width = max(sum(c.width for c in r) + GAP * (len(r) + 1) for r in rows)
    sheet = Image.new("RGB", (width, len(rows) * (HIGH + STRIP + GAP)), "white")
    pen, font, n = ImageDraw.Draw(sheet), ImageFont.load_default(56), 0
    for r, row in enumerate(rows):
        x, y = GAP, r * (HIGH + STRIP + GAP)
        for cell in row:
            n += 1
            pen.text((x + 6, y + 4), str(n), fill="black", font=font)
            sheet.paste(cell, (x, y + STRIP))
            x += cell.width + GAP
    os.makedirs(os.path.dirname(target), exist_ok=True)
    part = target + ".part"
    sheet.save(part, "PNG")
    os.replace(part, target)
