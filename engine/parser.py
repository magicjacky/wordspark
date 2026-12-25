"""Input parser, schema normalization, and phonics syllable helper for WordSpark."""

from __future__ import annotations

import csv
import json
import re
from pathlib import Path
from typing import Any


VOWEL_GROUPS = re.compile(r"[aeiouy]+", re.IGNORECASE)


def split_phonics_heuristic(word: str) -> list[str]:
    """Conservative fallback syllable/chunk splitter when syllables are omitted."""
    clean = word.strip()
    if not clean or " " in clean or "-" in clean:
        parts = [p for p in re.split(r"(\s+|-)", clean) if p.strip()]
        return parts or [clean]
    if len(clean) <= 4:
        return [clean]

    # Simple English vowel-cluster split for readability when author didn't supply syllables
    lower = clean.lower()
    matches = list(VOWEL_GROUPS.finditer(lower))
    if len(matches) <= 1:
        return [clean]
    # Ignore trailing silent 'e' when it is the only extra vowel cluster
    if len(matches) == 2 and lower.endswith("e") and matches[-1].start() == len(lower) - 1 and not lower.endswith("le"):
        return [clean]

    cuts: list[int] = [0]
    for i in range(len(matches) - 1):
        end_curr = matches[i].end()
        start_next = matches[i + 1].start()
        if i == len(matches) - 2 and lower.endswith("e") and matches[i + 1].start() == len(lower) - 1 and not lower.endswith("le"):
            continue
        gap = start_next - end_curr
        if gap <= 0:
            cut = start_next
        elif gap == 1:
            cut = end_curr
        else:
            # Keep common digraphs together
            pair = lower[end_curr : end_curr + 2]
            if pair in {"ch", "sh", "th", "ph", "wh", "tr", "dr", "br", "cr", "fr", "gr", "pr", "pl", "bl", "cl", "fl", "gl", "sl", "st", "sp", "sk", "ck"}:
                cut = end_curr
            else:
                cut = end_curr + 1
        if cut > cuts[-1] and cut < len(clean):
            cuts.append(cut)
    cuts.append(len(clean))
    chunks = [clean[cuts[i] : cuts[i + 1]] for i in range(len(cuts) - 1) if clean[cuts[i] : cuts[i + 1]]]
    return chunks if chunks else [clean]


def clean_zh_for_tts(zh: str) -> str:
    """Shorten Chinese gloss for clear dictation audio (strip parentheticals/slashes clutter)."""
    text = (zh or "").strip()
    text = re.sub(r"（[^）]*）|\([^)]*\)", "", text)
    # Keep up to 2 concise meanings separated by pause
    parts = [p.strip() for p in re.split(r"[；;，,、/]", text) if p.strip()]
    if not parts:
        return text
    return "，".join(parts[:2])


def normalize_word(raw: dict[str, Any], idx: int, unit_id: str) -> dict[str, Any]:
    word = str(raw.get("word") or raw.get("en") or raw.get("english") or "").strip()
    if not word:
        raise ValueError(f"Word item #{idx} in unit '{unit_id}' is missing 'word'")
    meaning = str(raw.get("meaning") or raw.get("zh") or raw.get("chinese") or "").strip()
    if not meaning:
        raise ValueError(f"Word '{word}' in unit '{unit_id}' is missing 'meaning'")

    ipa = str(raw.get("ipa") or raw.get("phonetic") or "").strip()
    if ipa and not (ipa.startswith("/") or ipa.startswith("[")):
        ipa = f"/{ipa}/"

    pos = str(raw.get("pos") or raw.get("part_of_speech") or "").strip()
    syllables_raw = raw.get("syllables") or raw.get("phonics")
    if isinstance(syllables_raw, list) and syllables_raw:
        syllables = [str(s).strip() for s in syllables_raw if str(s).strip()]
    elif isinstance(syllables_raw, str) and syllables_raw.strip():
        syllables = [s.strip() for s in re.split(r"[·•\-|/]", syllables_raw) if s.strip()]
    else:
        syllables = split_phonics_heuristic(word)

    example_en = str(raw.get("example_en") or raw.get("example") or "").strip()
    example_zh = str(raw.get("example_zh") or raw.get("example_cn") or "").strip()
    tip = str(raw.get("tip") or raw.get("memory_tip") or raw.get("note") or "").strip()
    tag = str(raw.get("tag") or "").strip()

    slug = re.sub(r"[^a-z0-9]+", "_", word.lower()).strip("_") or f"w{idx}"
    wid = str(raw.get("id") or f"{unit_id}_{idx:02d}_{slug}")

    return {
        "id": wid,
        "word": word,
        "ipa": ipa,
        "pos": pos,
        "syllables": syllables,
        "meaning": meaning,
        "dictation_zh": str(raw.get("dictation_zh") or clean_zh_for_tts(meaning)).strip(),
        "example_en": example_en,
        "example_zh": example_zh,
        "tip": tip,
        "tag": tag,
    }


def normalize_book(raw: dict[str, Any], book_idx: int = 0) -> dict[str, Any]:
    book_id = str(raw.get("id") or f"book_{book_idx + 1}").strip()
    title = str(raw.get("title") or raw.get("name") or f"英语词表 {book_idx + 1}").strip()
    grade = str(raw.get("grade") or "").strip()
    edition = str(raw.get("edition") or "通用词表").strip()
    subtitle = str(raw.get("subtitle") or "").strip()

    raw_units = raw.get("units")
    if not raw_units and raw.get("words"):
        raw_units = [{"id": f"{book_id}_u1", "title": raw.get("unit_title") or "核心词汇", "words": raw["words"]}]
    if not isinstance(raw_units, list) or not raw_units:
        raise ValueError(f"Book '{title}' has no units or words")

    units: list[dict[str, Any]] = []
    for u_idx, u in enumerate(raw_units, start=1):
        unit_id = str(u.get("id") or f"{book_id}_u{u_idx}").strip()
        unit_title = str(u.get("title") or u.get("name") or f"Unit {u_idx}").strip()
        unit_topic = str(u.get("topic") or u.get("subtitle") or "").strip()
        raw_words = u.get("words") or []
        words = [normalize_word(w, w_idx, unit_id) for w_idx, w in enumerate(raw_words, start=1)]
        if not words:
            continue
        units.append(
            {
                "id": unit_id,
                "title": unit_title,
                "topic": unit_topic,
                "words": words,
            }
        )

    if not units:
        raise ValueError(f"Book '{title}' produced 0 valid units")

    return {
        "id": book_id,
        "title": title,
        "grade": grade,
        "edition": edition,
        "subtitle": subtitle,
        "units": units,
    }


def load_wordpack_from_file(path: Path, default_title: str = "", default_edition: str = "", default_grade: str = "") -> dict[str, Any]:
    """Load a normalized WordSpark pack from JSON, CSV/TSV, XLSX, or simple TXT."""
    suffix = path.suffix.lower()
    if suffix == ".json":
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and "books" in data:
            books = [normalize_book(b, i) for i, b in enumerate(data["books"])]
            return {
                "schema_version": "wordspark.v1",
                "workbench_title": data.get("workbench_title") or default_title or "WordSpark 英语单词听写工作台",
                "subtitle": data.get("subtitle") or "真人双音朗读 · 自然拼读 · 自动报听写 · 错词本",
                "books": books,
            }
        if isinstance(data, dict):
            book = normalize_book(data, 0)
            return {
                "schema_version": "wordspark.v1",
                "workbench_title": default_title or f"{book['title']} · 英语单词听写工作台",
                "subtitle": "真人双音朗读 · 自然拼读 · 自动报听写 · 错词本",
                "books": [book],
            }
        if isinstance(data, list):
            book = normalize_book(
                {
                    "id": re.sub(r"[^a-zA-Z0-9]+", "_", path.stem).strip("_") or "custom",
                    "title": default_title or path.stem,
                    "grade": default_grade,
                    "edition": default_edition or "自建词表",
                    "units": [{"id": "u1", "title": "全部单词", "words": data}],
                },
                0,
            )
            return {
                "schema_version": "wordspark.v1",
                "workbench_title": default_title or f"{book['title']} · 英语单词听写工作台",
                "subtitle": "真人双音朗读 · 自然拼读 · 自动报听写 · 错词本",
                "books": [book],
            }

    rows: list[dict[str, Any]] = []
    if suffix in {".csv", ".tsv"}:
        delim = "\t" if suffix == ".tsv" else ","
        with path.open("r", encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f, delimiter=delim)
            for row in reader:
                if any((v or "").strip() for v in row.values()):
                    rows.append({k.strip().lower(): (v or "").strip() for k, v in row.items() if k})
    elif suffix in {".xlsx", ".xlsm"}:
        import openpyxl

        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
        ws = wb.active
        headers: list[str] = []
        for idx, row_vals in enumerate(ws.iter_rows(values_only=True)):
            vals = ["" if v is None else str(v).strip() for v in row_vals]
            if idx == 0:
                headers = [v.lower() for v in vals]
                continue
            if any(vals):
                rows.append({headers[i]: vals[i] for i in range(min(len(headers), len(vals))) if headers[i]})
        wb.close()
    elif suffix in {".txt", ".md"}:
        for line in path.read_text(encoding="utf-8-sig").splitlines():
            s = line.strip()
            if not s or s.startswith("#"):
                continue
            parts = [p.strip() for p in re.split(r"\t+|\s*\|\s*|\s+-\s+", s)]
            if len(parts) >= 2:
                rows.append({"word": parts[0], "meaning": parts[1], "ipa": parts[2] if len(parts) > 2 else "", "example_en": parts[3] if len(parts) > 3 else ""})
    else:
        raise ValueError(f"Unsupported input format: {suffix}. Supported: .json, .csv, .tsv, .xlsx, .txt")

    if not rows:
        raise ValueError(f"No word rows parsed from {path}")

    # Group rows by unit column if provided
    units_map: dict[str, list[dict[str, Any]]] = {}
    for r in rows:
        u_name = r.get("unit") or r.get("单元") or "Unit 1 核心词"
        word_obj = {
            "word": r.get("word") or r.get("en") or r.get("单词") or r.get("英文") or "",
            "meaning": r.get("meaning") or r.get("zh") or r.get("释义") or r.get("中文") or "",
            "ipa": r.get("ipa") or r.get("phonetic") or r.get("音标") or "",
            "pos": r.get("pos") or r.get("词性") or "",
            "syllables": r.get("syllables") or r.get("phonics") or r.get("拼读") or "",
            "example_en": r.get("example_en") or r.get("example") or r.get("例句") or "",
            "example_zh": r.get("example_zh") or r.get("例句翻译") or "",
            "tip": r.get("tip") or r.get("助记") or r.get("易错提示") or "",
        }
        units_map.setdefault(u_name, []).append(word_obj)

    book_slug = re.sub(r"[^a-zA-Z0-9]+", "_", path.stem).strip("_").lower() or "custom_book"
    book = normalize_book(
        {
            "id": book_slug,
            "title": default_title or path.stem,
            "grade": default_grade,
            "edition": default_edition or "自建词表",
            "units": [
                {"id": f"{book_slug}_u{i}", "title": u_title, "words": u_words}
                for i, (u_title, u_words) in enumerate(units_map.items(), start=1)
            ],
        },
        0,
    )
    return {
        "schema_version": "wordspark.v1",
        "workbench_title": default_title or f"{book['title']} · 英语单词听写工作台",
        "subtitle": "真人双音朗读 · 自然拼读 · 自动报听写 · 错词本",
        "books": [book],
    }
