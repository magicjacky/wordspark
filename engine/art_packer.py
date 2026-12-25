#!/usr/bin/env python3
"""WordSpark 2.0 (WordQuest) Art Pipeline (2-level WorkBuddy Open Platform compliant):
- core_art/: 12 bundled core game art assets (528 KB)
- word_sheets/: 12 tile-exact 4x2 WebP sheets + index.json (96 built-in Grade 5 illustrations)
- slice_grid_sheet(): slices any newly generated 4x2 grid image into per-word WebP cards
- collect_word_art_uris(): resolves custom sliced art dirs + built-in 96-word atlas sheets
"""
from __future__ import annotations

import base64
import io
import json
import shutil
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
CORE_DIR = ROOT / "core_art"
WORD_SHEETS_DIR = ROOT / "word_sheets"
LEGACY_BANK_DIR = ROOT / "assets" / "word_art_bank"
LEGACY_CORE_DIR = ROOT / "assets" / "core_art"
LEGACY_UI_DIR = ROOT / "assets" / "wordquest"
UI_DIR = ROOT / "ui"


def slugify_word(word: str) -> str:
    return word.strip().lower().replace(" ", "_").replace("-", "_")


def to_data_uri(path: Path) -> str:
    ext = path.suffix.lower().lstrip(".")
    mime = "image/webp" if ext == "webp" else f"image/{ext}"
    return f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode('ascii')}"


def _pil_to_webp_uri(im: Image.Image, quality: int = 84) -> str:
    buf = io.BytesIO()
    im.save(buf, "WEBP", quality=quality, method=4)
    return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def remove_white_bg_floodfill(im: Image.Image, thresh: int = 236, soft_band: int = 26) -> Image.Image:
    rgba = im.convert("RGBA")
    arr = np.array(rgba, dtype=np.uint8)
    h, w, _ = arr.shape
    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)

    min_c = np.minimum(np.minimum(r, g), b)
    max_c = np.maximum(np.maximum(r, g), b)
    chroma = max_c - min_c
    is_bg_cand = (min_c >= thresh) & (chroma <= 26)

    visited = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        if is_bg_cand[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if is_bg_cand[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if is_bg_cand[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if is_bg_cand[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_bg_cand[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    alpha = np.full((h, w), 255, dtype=np.uint8)
    alpha[visited] = 0
    pad_v = np.pad(visited, 1, mode="constant", constant_values=False)
    fringe = (
        pad_v[:-2, 1:-1] | pad_v[2:, 1:-1] | pad_v[1:-1, :-2] | pad_v[1:-1, 2:]
        | pad_v[:-2, :-2] | pad_v[:-2, 2:] | pad_v[2:, :-2] | pad_v[2:, 2:]
    ) & (~visited)
    lum = (r + g + b) / 3.0
    fringe_fade = fringe & (lum > (thresh - soft_band)) & (chroma <= 42)
    t = np.clip((thresh - lum[fringe_fade]) / float(soft_band), 0.0, 1.0)
    alpha[fringe_fade] = (t * 255).astype(np.uint8)

    arr[:, :, 3] = alpha
    out = Image.fromarray(arr, "RGBA")
    bbox = out.getbbox()
    if bbox:
        x0, y0, x1, y1 = bbox
        out = out.crop((max(0, x0 - 6), max(0, y0 - 6), min(w, x1 + 6), min(h, y1 + 6)))
    return out


def slice_grid_sheet(
    img_path: Path,
    words: list[str],
    out_dir: Path,
    cols: int = 4,
    rows: int = 2,
    size: int = 360,
) -> dict[str, Path]:
    """Slice a generated grid illustration sheet (default 4x2 = 8 words) into crisp square WebP cards."""
    out_dir.mkdir(parents=True, exist_ok=True)
    im = Image.open(img_path).convert("RGB")
    w, h = im.size
    col_w = w / float(cols)
    row_h = h / float(rows)
    saved: dict[str, Path] = {}

    for idx, word in enumerate(words):
        if idx >= cols * rows:
            break
        r_i = idx // cols
        c_i = idx % cols
        x0, x1 = int(round(c_i * col_w)), int(round((c_i + 1) * col_w))
        y0, y1 = int(round(r_i * row_h)), int(round((r_i + 1) * row_h))
        cell = im.crop((x0, y0, x1, y1))
        carr = np.array(cell)
        non_white = (carr[:, :, 0] < 250) | (carr[:, :, 1] < 250) | (carr[:, :, 2] < 248)
        ys, xs = np.where(non_white)
        if len(xs) > 100 and len(ys) > 100:
            cx0, cx1 = int(xs.min()), int(xs.max())
            cy0, cy1 = int(ys.min()), int(ys.max())
            cw, ch = cx1 - cx0, cy1 - cy0
            inset_x = max(8, int(cw * 0.056))
            inset_y = max(8, int(ch * 0.056))
            cropped = cell.crop((cx0 + inset_x, cy0 + inset_y, cx1 - inset_x, cy1 - inset_y))
        else:
            cropped = cell.crop((int(cell.width * 0.06), int(cell.height * 0.06), int(cell.width * 0.94), int(cell.height * 0.94)))

        cw, ch = cropped.size
        side = min(cw, ch)
        sx0, sy0 = (cw - side) // 2, (ch - side) // 2
        sq = cropped.crop((sx0, sy0, sx0 + side, sy0 + side)).resize((size, size), Image.LANCZOS)

        out_p = out_dir / f"{slugify_word(word)}.webp"
        sq.save(out_p, "WEBP", quality=84, method=5)
        saved[word.strip().lower()] = out_p
    return saved


def load_core_art_dict(core_dir: Path | None = None) -> dict:
    cdir = core_dir if (core_dir and core_dir.is_dir()) else (CORE_DIR if CORE_DIR.is_dir() else LEGACY_CORE_DIR)
    return {
        "arenas": {
            "day": to_data_uri(cdir / "arena_day.webp"),
            "night": to_data_uri(cdir / "arena_night.webp"),
        },
        "heroes": {
            h: {
                "idle": to_data_uri(cdir / f"hero_{h}_idle.webp"),
                "attack": to_data_uri(cdir / f"hero_{h}_attack.webp"),
            }
            for h in ("mia", "max", "ollie")
        },
        "monsters": {
            m: to_data_uri(cdir / f"monster_{m}.webp")
            for m in ("slime", "gremlin", "drake", "owl_king")
        },
    }


def collect_word_art_uris(words: list[str], extra_dirs: list[Path] | None = None) -> tuple[dict[str, str], list[str]]:
    """Resolve word illustration URIs:
    1) extra_dirs (user custom sliced art)
    2) word_sheets/index.json (bundled 12 tile-exact 4x2 WebP atlas sheets = 96 Grade 5 words)
    3) legacy assets/word_art_bank/ if present
    """
    search_dirs: list[Path] = [d for d in (extra_dirs or []) if d and d.is_dir()]
    if LEGACY_BANK_DIR.is_dir():
        search_dirs.append(LEGACY_BANK_DIR)

    # Load sheet index if available
    sheet_index: dict[str, tuple[str, int, int, int]] = {}
    idx_path = WORD_SHEETS_DIR / "index.json"
    if idx_path.is_file():
        meta = json.loads(idx_path.read_text(encoding="utf-8"))
        tile_sz = int(meta.get("tile_size", 360))
        for sheet_name, wlist in meta.get("sheets", {}).items():
            for i, w in enumerate(wlist):
                sheet_index[w.strip().lower()] = (sheet_name, i % 4, i // 4, tile_sz)

    loaded_sheets: dict[str, Image.Image] = {}
    found: dict[str, str] = {}
    missing: list[str] = []
    seen = set()

    for raw_w in words:
        wl = raw_w.strip().lower()
        if not wl or wl in seen:
            continue
        seen.add(wl)
        slug = slugify_word(raw_w)

        # Priority 1: custom extra_dirs
        hit: Path | None = None
        for d in (extra_dirs or []):
            if not d or not d.is_dir():
                continue
            for ext in (".webp", ".png", ".jpg", ".jpeg"):
                cand = d / f"{slug}{ext}"
                if cand.is_file():
                    hit = cand
                    break
            if hit:
                break
        if hit:
            found[wl] = to_data_uri(hit)
            continue

        # Priority 2: bundled 12x 4x2 atlas sheets (2-level WorkBuddy compliant!)
        if wl in sheet_index:
            sname, ci, ri, tsz = sheet_index[wl]
            sp = WORD_SHEETS_DIR / sname
            if sp.is_file():
                if sname not in loaded_sheets:
                    loaded_sheets[sname] = Image.open(sp).convert("RGB")
                tile = loaded_sheets[sname].crop((ci * tsz, ri * tsz, (ci + 1) * tsz, (ri + 1) * tsz))
                found[wl] = _pil_to_webp_uri(tile, quality=84)
                continue

        # Priority 3: legacy flat bank
        if LEGACY_BANK_DIR.is_dir():
            for ext in (".webp", ".png", ".jpg", ".jpeg"):
                cand = LEGACY_BANK_DIR / f"{slug}{ext}"
                if cand.is_file():
                    found[wl] = to_data_uri(cand)
                    break
            if wl in found:
                continue

        missing.append(raw_w)
    return found, missing


def pack_two_level_assets() -> None:
    """Sync UI + Core Art + stitch 96 Grade 5 cards into 12 exact 4x2 WebP atlas sheets for 2-level packaging."""
    UI_DIR.mkdir(parents=True, exist_ok=True)
    CORE_DIR.mkdir(parents=True, exist_ok=True)
    WORD_SHEETS_DIR.mkdir(parents=True, exist_ok=True)

    for fname in ("template.html", "styles.css", "app.js"):
        src = LEGACY_UI_DIR / fname
        if src.is_file():
            shutil.copy2(src, UI_DIR / fname)

    for p in LEGACY_CORE_DIR.glob("*.webp"):
        shutil.copy2(p, CORE_DIR / p.name)

    groups = [
        ("sheet_01.webp", ["polite", "helpful", "strict", "clever", "shy", "hard-working", "homework", "wash"]),
        ("sheet_02.webp", ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday", "weekend"]),
        ("sheet_03.webp", ["sandwich", "salad", "hamburger", "ice cream", "fresh", "healthy", "sweet", "hot"]),
        ("sheet_04.webp", ["thirsty", "favourite", "dance", "draw", "cartoon", "cook", "swim", "speak"]),
        ("sheet_05.webp", ["clock", "plant", "bottle", "bike", "photo", "front", "between", "above"]),
        ("sheet_06.webp", ["beside", "behind", "forest", "river", "lake", "mountain", "bridge", "village"]),
        ("sheet_07.webp", ["exercise", "usually", "always", "often", "sometimes", "clean", "busy", "start"]),
        ("sheet_08.webp", ["finish", "late", "early", "sound", "need", "walk", "shop", "win"]),
        ("sheet_09.webp", ["spring", "summer", "autumn", "winter", "season", "picnic", "snowman", "January"]),
        ("sheet_10.webp", ["February", "March", "April", "June", "August", "September", "October", "December"]),
        ("sheet_11.webp", ["first", "second", "third", "fourth", "fifth", "twelfth", "twentieth", "mine"]),
        ("sheet_12.webp", ["yours", "ours", "theirs", "climbing", "eating", "sleeping", "keep", "turn"]),
    ]
    tsz = 320
    sheets_meta: dict[str, list[str]] = {}
    for sname, wlist in groups:
        atlas = Image.new("RGB", (tsz * 4, tsz * 2), (255, 250, 240))
        for i, w in enumerate(wlist):
            src_card = LEGACY_BANK_DIR / f"{slugify_word(w)}.webp"
            im = Image.open(src_card).convert("RGB").resize((tsz, tsz), Image.LANCZOS)
            atlas.paste(im, ((i % 4) * tsz, (i // 4) * tsz))
        atlas.save(WORD_SHEETS_DIR / sname, "WEBP", quality=82, method=6)
        sheets_meta[sname] = wlist

    (WORD_SHEETS_DIR / "index.json").write_text(
        json.dumps({"tile_size": tsz, "cols": 4, "rows": 2, "sheets": sheets_meta}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    sheet_kb = sum(p.stat().st_size for p in WORD_SHEETS_DIR.glob("*.webp")) / 1024.0
    core_kb = sum(p.stat().st_size for p in CORE_DIR.glob("*.webp")) / 1024.0
    print(f"TWO_LEVEL_READY: core_art={core_kb:.1f} KB (12 files), word_sheets={sheet_kb:.1f} KB (12 sheets = 96 words)")


if __name__ == "__main__":
    pack_two_level_assets()
