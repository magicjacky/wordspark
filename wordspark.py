#!/usr/bin/env python3
"""WordSpark 2.0 (WordQuest) CLI:
Turn textbook vocabulary photos/CSV/XLSX/JSON into an offline Studio Ghibli storybook
RPG vocabulary adventure workbench with real Neural TTS, 60fps monster battles,
60-second electric picture-word blitz, hands-free dictation, and illustrated 4-line A4 printing.
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
import zipfile
from pathlib import Path

from engine.art_packer import CORE_DIR, UI_DIR, WORD_SHEETS_DIR, collect_word_art_uris, slice_grid_sheet
from engine.audio_synth import synthesize_audio_bank
from engine.builder import (
    build_singlefile_html,
    extract_embedded_state,
    generate_4x2_sheet_prompts,
    merge_packs,
    remap_audio_bank_to_wq,
)
from engine.parser import load_wordpack_from_file


SKILL_ROOT = Path(__file__).resolve().parent
ASSETS_DIR = UI_DIR if UI_DIR.is_dir() else (SKILL_ROOT / "assets" / "wordquest")
CORE_ART_DIR = CORE_DIR if CORE_DIR.is_dir() else (SKILL_ROOT / "assets" / "core_art")
DEFAULT_CACHE_DIR = SKILL_ROOT / "work" / "tts_cache"


def cmd_doctor(_args: argparse.Namespace) -> int:
    print("WordSpark 2.0 (WordQuest) Environment Check")
    print("-------------------------------------------")
    print(f"Python: {sys.version.split()[0]} ({sys.executable})")
    for mod in ("edge_tts", "PIL", "numpy", "openpyxl"):
        try:
            __import__(mod)
            print(f"  [OK] {mod}")
        except Exception as e:
            print(f"  [WARN] {mod}: {e}")
    ffmpeg = shutil.which("ffmpeg")
    print(f"  [{'OK' if ffmpeg else 'WARN'}] ffmpeg: {ffmpeg or 'not found (MP3 compression skipped, still works)'}")
    for req in ("template.html", "styles.css", "app.js"):
        p = ASSETS_DIR / req
        print(f"  [{'OK' if p.exists() else 'FAIL'}] ui/{req}")
    core_cnt = len(list(CORE_ART_DIR.glob("*.webp"))) if CORE_ART_DIR.is_dir() else 0
    sheet_cnt = len(list(WORD_SHEETS_DIR.glob("*.webp"))) if WORD_SHEETS_DIR.is_dir() else 0
    print(f"  [{'OK' if core_cnt >= 12 else 'FAIL'}] core_art: {core_cnt}/12 files")
    print(f"  [{'OK' if sheet_cnt >= 12 else 'WARN'}] word_sheets: {sheet_cnt} sheets ({sheet_cnt * 8} built-in word illustrations)")
    return 0


def _parse_art_dirs(args: argparse.Namespace) -> list[Path]:
    return [Path(args.art_dir).resolve()] if getattr(args, "art_dir", "") else []


def cmd_build(args: argparse.Namespace) -> int:
    input_path = Path(args.input).resolve()
    output_path = Path(args.output).resolve()
    cache_dir = Path(args.cache_dir).resolve() if args.cache_dir else DEFAULT_CACHE_DIR

    pack = load_wordpack_from_file(
        input_path,
        default_title=args.title or "",
        default_edition=args.edition or "",
        default_grade=args.grade or "",
    )
    raw_audio = synthesize_audio_bank(
        pack,
        cache_dir=cache_dir,
        include_uk=not args.no_uk,
        include_example=not args.no_example,
        include_zh=not args.no_zh,
        concurrency=args.concurrency,
        skip_audio=args.no_audio,
    )
    wq_audio = remap_audio_bank_to_wq(pack, raw_audio)
    stats = build_singlefile_html(
        pack=pack,
        wq_audio_map=wq_audio,
        assets_dir=ASSETS_DIR,
        core_art_dir=CORE_ART_DIR,
        output_html=output_path,
        title_override=args.workbench_title or "",
        extra_art_dirs=_parse_art_dirs(args),
    )
    print(json.dumps({"ok": True, "action": "build", **stats}, ensure_ascii=False, indent=2))
    return 0


def cmd_append(args: argparse.Namespace) -> int:
    target_html = Path(args.target).resolve()
    input_path = Path(args.input).resolve()
    output_path = Path(args.output).resolve() if args.output else target_html
    cache_dir = Path(args.cache_dir).resolve() if args.cache_dir else DEFAULT_CACHE_DIR

    base_pack, base_audio, base_word_art = extract_embedded_state(target_html)
    incoming_pack = load_wordpack_from_file(
        input_path,
        default_title=args.title or "",
        default_edition=args.edition or "",
        default_grade=args.grade or "",
    )
    raw_new_audio = synthesize_audio_bank(
        incoming_pack,
        cache_dir=cache_dir,
        include_uk=not args.no_uk,
        include_example=not args.no_example,
        include_zh=not args.no_zh,
        concurrency=args.concurrency,
        skip_audio=args.no_audio,
    )
    new_wq_audio = remap_audio_bank_to_wq(incoming_pack, raw_new_audio)
    merged_pack = merge_packs(base_pack, incoming_pack)
    merged_audio = {**base_audio, **new_wq_audio}
    stats = build_singlefile_html(
        pack=merged_pack,
        wq_audio_map=merged_audio,
        assets_dir=ASSETS_DIR,
        core_art_dir=CORE_ART_DIR,
        output_html=output_path,
        title_override=args.workbench_title or "",
        extra_art_dirs=_parse_art_dirs(args),
        preserved_word_art=base_word_art,
    )
    print(json.dumps({"ok": True, "action": "append", **stats}, ensure_ascii=False, indent=2))
    return 0


def cmd_slice_sheet(args: argparse.Namespace) -> int:
    sheet_path = Path(args.sheet).resolve()
    words = [w.strip() for w in args.words.split(",") if w.strip()]
    out_dir = Path(args.out_dir).resolve() if args.out_dir else (SKILL_ROOT / "work" / "custom_art")
    saved = slice_grid_sheet(sheet_path, words, out_dir=out_dir, cols=args.cols, rows=args.rows, size=args.size)
    print(json.dumps({
        "ok": True,
        "action": "slice-sheet",
        "sheet": str(sheet_path),
        "out_dir": str(out_dir),
        "count": len(saved),
        "words": list(saved.keys()),
    }, ensure_ascii=False, indent=2))
    return 0


def cmd_prompt_sheets(args: argparse.Namespace) -> int:
    pack = load_wordpack_from_file(Path(args.input).resolve())
    all_objs = []
    for b in pack.get("books", []):
        for u in b.get("units", []):
            for w in u.get("words", []):
                all_objs.append({"word": w["word"], "meaning": w.get("meaning", "")})
    found, _ = collect_word_art_uris([o["word"] for o in all_objs], extra_dirs=_parse_art_dirs(args))
    missing = [o for o in all_objs if o["word"].strip().lower() not in found]
    text = generate_4x2_sheet_prompts(missing)
    if args.out:
        out_p = Path(args.out).resolve()
        out_p.write_text(text, encoding="utf-8")
        print(json.dumps({"ok": True, "missing_count": len(missing), "out": str(out_p)}, ensure_ascii=False))
    else:
        print(text or "All words already have built-in hand-painted illustrations!")
    return 0


def cmd_pack_skill(args: argparse.Namespace) -> int:
    """Package strictly 2-level (< 3 MB uncompressed) WorkBuddy Open Platform compliant ZIP."""
    out_zip = Path(args.output or (SKILL_ROOT / "wordspark-workbuddy.zip")).resolve()
    static_files = [
        "SKILL.md",
        "workbuddy.json",
        "README.md",
        "LICENSE",
        "_icon.svg",
        "requirements.txt",
        "wordspark.py",
        "engine/__init__.py",
        "engine/parser.py",
        "engine/audio_synth.py",
        "engine/art_packer.py",
        "engine/builder.py",
        "ui/template.html",
        "ui/styles.css",
        "ui/app.js",
        "data/sample_grade8_unit.csv",
    ]
    out_zip.parent.mkdir(parents=True, exist_ok=True)
    count = 0
    uncompressed = 0
    max_depth = 0

    def _add(zf: zipfile.ZipFile, full: Path, rel: str) -> None:
        nonlocal count, uncompressed, max_depth
        arc = f"wordspark/{rel}"
        depth = len(Path(rel).parts)
        assert depth <= 2, f"ZIP depth violation ({depth}): {arc}"
        max_depth = max(max_depth, depth)
        zf.write(full, arcname=arc)
        count += 1
        uncompressed += full.stat().st_size

    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for rel in static_files:
            full = SKILL_ROOT / rel
            if full.exists():
                _add(zf, full, rel)
        for p in sorted(CORE_DIR.glob("*.webp")):
            _add(zf, p, f"core_art/{p.name}")
        for p in sorted(WORD_SHEETS_DIR.glob("*")):
            if p.is_file():
                _add(zf, p, f"word_sheets/{p.name}")

    print(json.dumps({
        "ok": True,
        "zip": str(out_zip),
        "files": count,
        "max_subdir_depth": max_depth,
        "uncompressed_mb": round(uncompressed / (1024 * 1024), 2),
        "zip_mb": round(out_zip.stat().st_size / (1024 * 1024), 2),
    }, ensure_ascii=False))
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="WordSpark 2.0 (WordQuest) offline illustrated RPG vocabulary studio")
    sub = p.add_subparsers(dest="command", required=True)

    sp_doc = sub.add_parser("doctor", help="Check Python dependencies, core_art, and word_sheets")
    sp_doc.set_defaults(func=cmd_doctor)

    def add_common_flags(sp: argparse.ArgumentParser) -> None:
        sp.add_argument("--cache-dir", default="", help="Directory to cache synthesized MP3 clips")
        sp.add_argument("--art-dir", default="", help="Optional extra folder of custom sliced word WebP/PNG cards")
        sp.add_argument("--concurrency", type=int, default=12, help="Max concurrent Edge-TTS tasks")
        sp.add_argument("--no-uk", action="store_true", help="Skip UK pronunciation clips")
        sp.add_argument("--no-example", action="store_true", help="Skip example sentence clips")
        sp.add_argument("--no-zh", action="store_true", help="Skip Chinese dictation prompt clips")
        sp.add_argument("--no-audio", action="store_true", help="Skip TTS synthesis")

    sp_build = sub.add_parser("build", help="Build a standalone WordQuest 2.0 HTML workbench")
    sp_build.add_argument("--input", "-i", required=True, help="Input vocabulary file (.json/.csv/.tsv/.xlsx/.txt)")
    sp_build.add_argument("--output", "-o", required=True, help="Output standalone .html path")
    sp_build.add_argument("--title", default="", help="Book title override")
    sp_build.add_argument("--edition", default="", help="Textbook edition label")
    sp_build.add_argument("--grade", default="", help="Grade label")
    sp_build.add_argument("--workbench-title", default="", help="Overall HTML title override")
    add_common_flags(sp_build)
    sp_build.set_defaults(func=cmd_build)

    sp_app = sub.add_parser("append", help="Losslessly append a new book/unit into an existing WordQuest HTML")
    sp_app.add_argument("--target", "-t", required=True, help="Existing WordQuest HTML file")
    sp_app.add_argument("--input", "-i", required=True, help="New vocabulary file to append")
    sp_app.add_argument("--output", "-o", default="", help="Output HTML path (defaults to overwriting --target)")
    sp_app.add_argument("--title", default="", help="Book title override")
    sp_app.add_argument("--edition", default="", help="Textbook edition label")
    sp_app.add_argument("--grade", default="", help="Grade label")
    sp_app.add_argument("--workbench-title", default="", help="Overall HTML title override")
    add_common_flags(sp_app)
    sp_app.set_defaults(func=cmd_append)

    sp_slice = sub.add_parser("slice-sheet", help="Slice a 4x2 word illustration sheet into per-word WebP cards")
    sp_slice.add_argument("--sheet", "-s", required=True, help="Path to 4x2 grid image (.png/.jpg)")
    sp_slice.add_argument("--words", "-w", required=True, help="Comma-separated word list left-to-right, top-to-bottom")
    sp_slice.add_argument("--out-dir", "-d", default="", help="Target folder for sliced cards")
    sp_slice.add_argument("--cols", type=int, default=4)
    sp_slice.add_argument("--rows", type=int, default=2)
    sp_slice.add_argument("--size", type=int, default=360)
    sp_slice.set_defaults(func=cmd_slice_sheet)

    sp_pr = sub.add_parser("prompt-sheets", help="Generate 4x2 storybook illustration prompts for missing words")
    sp_pr.add_argument("--input", "-i", required=True, help="Input vocabulary file")
    sp_pr.add_argument("--art-dir", default="", help="Optional extra folder of already sliced art")
    sp_pr.add_argument("--out", "-o", default="", help="Optional output .txt file")
    sp_pr.set_defaults(func=cmd_prompt_sheets)

    sp_pack = sub.add_parser("pack-skill", help="Package 2-level WorkBuddy Open Platform compliant ZIP")
    sp_pack.add_argument("--output", "-o", default="", help="Output zip path")
    sp_pack.set_defaults(func=cmd_pack_skill)

    return p


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
