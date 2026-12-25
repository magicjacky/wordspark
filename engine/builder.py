"""WordSpark 2.0 (WordQuest) Single-File HTML Builder & Lossless Multi-Book Merger."""

from __future__ import annotations

import json
import re
from datetime import datetime
from pathlib import Path
from typing import Any

from engine.art_packer import collect_word_art_uris, load_core_art_dict


def _extract_script_json(html_text: str, script_id: str) -> Any:
    m = re.search(
        rf'<script[^>]*id="{re.escape(script_id)}"[^>]*>(.*?)</script>',
        html_text,
        re.DOTALL,
    )
    if not m:
        return None
    raw = m.group(1).strip().replace(r"<\/script", "</script").replace(r"<\!--", "<!--")
    return json.loads(raw)


def extract_embedded_state(html_path: Path) -> tuple[dict[str, Any], dict[str, str], dict[str, str]]:
    """Extract embedded data pack, audio map, and word illustrations from an existing WordSpark 2.0 HTML."""
    text = html_path.read_text(encoding="utf-8")
    data = _extract_script_json(text, "wq-data")
    if data is None:
        # Backward compatibility with v1 HTML if ever passed
        data = _extract_script_json(text, "wordspark-pack")
    if data is None:
        raise ValueError(f"Could not find embedded WordSpark data in {html_path}")

    # Ensure `books` list format
    if "books" not in data:
        data = {
            "id": data.get("id", "book_1"),
            "workbench_title": data.get("title", "魔法单词大冒险"),
            "books": [{
                "id": data.get("id", "book_1"),
                "title": data.get("title", "英语词库"),
                "units": data.get("units", []),
            }],
        }

    audio_map = _extract_script_json(text, "wq-audio") or {}
    art_obj = _extract_script_json(text, "wq-art") or {}
    existing_word_art = dict(art_obj.get("words") or {})
    return data, audio_map, existing_word_art


def merge_packs(base_pack: dict[str, Any], incoming_pack: dict[str, Any]) -> dict[str, Any]:
    """Losslessly merge incoming books/units into base_pack without dropping prior books."""
    merged_books = list(base_pack.get("books", []))
    by_id = {b["id"]: i for i, b in enumerate(merged_books)}

    for new_book in incoming_pack.get("books", []):
        bid = new_book["id"]
        if bid not in by_id:
            by_id[bid] = len(merged_books)
            merged_books.append(new_book)
        else:
            existing = merged_books[by_id[bid]]
            existing_units = list(existing.get("units", []))
            u_by_id = {u["id"]: idx for idx, u in enumerate(existing_units)}
            for nu in new_book.get("units", []):
                if nu["id"] in u_by_id:
                    existing_units[u_by_id[nu["id"]]] = nu
                else:
                    u_by_id[nu["id"]] = len(existing_units)
                    existing_units.append(nu)
            existing["units"] = existing_units

    return {
        "id": base_pack.get("id") or "wordquest_v2",
        "schema_version": "wordspark.v2",
        "workbench_title": base_pack.get("workbench_title") or incoming_pack.get("workbench_title") or "魔法单词大冒险",
        "built_at": datetime.now().strftime("%Y-%m-%d %H:%M"),
        "books": merged_books,
    }


def remap_audio_bank_to_wq(pack: dict[str, Any], raw_audio_bank: dict[str, str]) -> dict[str, str]:
    """Convert hash-keyed audio_synth output into clean `us:<word>` / `uk:<word>` / `ex:<word>` / `zh:<word>` data URIs."""
    wq_audio: dict[str, str] = {}
    for book in pack.get("books", []):
        for unit in book.get("units", []):
            for w in unit.get("words", []):
                wl = w["word"].strip().lower()
                for prefix, field in (("us", "audio_us"), ("uk", "audio_uk"), ("ex", "audio_ex"), ("zh", "audio_zh")):
                    k = w.get(field)
                    if k and k in raw_audio_bank:
                        val = raw_audio_bank[k]
                        wq_audio[f"{prefix}:{wl}"] = val if val.startswith("data:") else f"data:audio/mpeg;base64,{val}"
    return wq_audio


def _safe_json(obj: Any) -> str:
    raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    return raw.replace("</script", "<\\/script").replace("<!--", "<\\!--")


def generate_4x2_sheet_prompts(missing_words: list[dict[str, str]]) -> str:
    """Build copy-paste-ready 4x2 zero-text Studio Ghibli prompts (8 words per image)
    for Doubao Seedream / Nano Banana / Lovart."""
    if not missing_words:
        return ""
    blocks: list[str] = []
    for batch_idx in range(0, len(missing_words), 8):
        chunk = missing_words[batch_idx : batch_idx + 8]
        sheet_num = batch_idx // 8 + 1
        word_list_csv = ",".join(item["word"] for item in chunk)
        row_desc = []
        for i, item in enumerate(chunk):
            pos_label = f"第{1 if i < 4 else 2}排第{(i % 4) + 1}格"
            row_desc.append(f"- {pos_label}（{item['word']}）：用生动可爱的儿童绘本画面表现「{item['meaning']}」的典型情景，不要出现任何文字")
        prompt = (
            f"=== 第 {sheet_num} 张 4×2 单词绘本八宫格（对应切图词表：{word_list_csv}）===\n"
            f"请生成一张 16:9 横版、严格对齐的 4 列 × 2 行（共 8 格等大圆角暖米白卡片）儿童绘本水彩单词插画表，格间留均匀纯白缝隙。\n"
            f"【统一画风】温暖治愈的宫崎骏/日系儿童绘本水彩与柔和深棕墨线手绘风，色彩明快柔和，主体居中留白舒适。\n"
            f"【硬性要求】整张图严禁出现任何英文字母、汉字、数字或标签，只画纯画面！\n"
            f"【8 格内容（从左到右、从上到下）】\n"
            + "\n".join(row_desc)
            + f"\n\n# 生成保存为 sheet_{sheet_num}.png 后，运行自动切图命令：\n"
            f'# py -X utf8 wordspark.py slice-sheet --sheet "sheet_{sheet_num}.png" --words "{word_list_csv}"\n'
        )
        blocks.append(prompt)
    return "\n\n".join(blocks)


def build_singlefile_html(
    pack: dict[str, Any],
    wq_audio_map: dict[str, str],
    assets_dir: Path,
    core_art_dir: Path,
    output_html: Path,
    title_override: str = "",
    extra_art_dirs: list[Path] | None = None,
    preserved_word_art: dict[str, str] | None = None,
) -> dict[str, Any]:
    """Assemble standalone single-file WordQuest 2.0 HTML with core game art, word illustrations, and offline audio."""
    tpl = (assets_dir / "template.html").read_text(encoding="utf-8")
    css = (assets_dir / "styles.css").read_text(encoding="utf-8")
    js = (assets_dir / "app.js").read_text(encoding="utf-8")

    wb_title = title_override or pack.get("workbench_title") or (
        pack["books"][0]["title"] if len(pack.get("books", [])) == 1 else "魔法单词大冒险"
    )

    clean_books = []
    all_word_objs: list[dict[str, str]] = []
    total_units = 0
    for b in pack.get("books", []):
        clean_units = []
        for u in b.get("units", []):
            total_units += 1
            clean_words = []
            for w in u.get("words", []):
                clean_words.append({
                    "word": w["word"],
                    "ipa": w.get("ipa", ""),
                    "pos": w.get("pos", ""),
                    "syllables": w.get("syllables", [w["word"]]),
                    "meaning": w.get("meaning", ""),
                    "example_en": w.get("example_en", ""),
                    "example_zh": w.get("example_zh", ""),
                    "tip": w.get("tip", ""),
                })
                all_word_objs.append({"word": w["word"], "meaning": w.get("meaning", "")})
            clean_units.append({
                "id": u.get("id", f"u{total_units}"),
                "title": u.get("title", f"Unit {total_units}"),
                "topic": u.get("topic", ""),
                "words": clean_words,
            })
        clean_books.append({
            "id": b.get("id", f"book_{len(clean_books)+1}"),
            "title": b.get("title", "英语词库"),
            "grade": b.get("grade", ""),
            "edition": b.get("edition", ""),
            "units": clean_units,
        })

    wq_data = {
        "id": pack.get("id") or "wordquest_v2",
        "schema_version": "wordspark.v2",
        "workbench_title": wb_title,
        "title": wb_title,
        "built_at": datetime.now().strftime("%Y-%m-%d %H:%M"),
        "books": clean_books,
    }

    # Assemble art bundle: 528 KB core art + preserved art + extra dirs + 96-word built-in bank
    core_art = load_core_art_dict(core_art_dir)
    word_names = [o["word"] for o in all_word_objs]
    found_art, _ = collect_word_art_uris(word_names, extra_dirs=extra_art_dirs)
    merged_word_art: dict[str, str] = {}
    if preserved_word_art:
        merged_word_art.update(preserved_word_art)
    merged_word_art.update(found_art)

    # Trim word art & audio strictly to words present in this build
    active_words_lc = {w.strip().lower() for w in word_names}
    trimmed_word_art = {k: v for k, v in merged_word_art.items() if k in active_words_lc}
    trimmed_audio = {
        k: v for k, v in wq_audio_map.items()
        if ":" in k and k.split(":", 1)[1] in active_words_lc
    }

    missing_word_objs: list[dict[str, str]] = []
    seen_missing = set()
    for o in all_word_objs:
        wl = o["word"].strip().lower()
        if wl not in trimmed_word_art and wl not in seen_missing:
            seen_missing.add(wl)
            missing_word_objs.append(o)

    art_bundle = {**core_art, "words": trimmed_word_art}

    html_out = (
        tpl.replace("__PAGE_TITLE__", f"WordQuest · {wb_title}")
        .replace("__WORKBENCH_TITLE__", wb_title)
        .replace("__INLINE_CSS__", css)
        .replace("__WQ_DATA_JSON__", _safe_json(wq_data))
        .replace("__WQ_ART_JSON__", _safe_json(art_bundle))
        .replace("__WQ_AUDIO_JSON__", _safe_json(trimmed_audio))
        .replace("__INLINE_JS__", js)
    )

    output_html.parent.mkdir(parents=True, exist_ok=True)
    output_html.write_text(html_out, encoding="utf-8")

    # If any words lack raster illustrations, auto-write a helper 4x2 prompt sheet file beside the HTML
    prompt_file = None
    if missing_word_objs:
        prompt_text = generate_4x2_sheet_prompts(missing_word_objs)
        prompt_path = output_html.with_name(output_html.stem + "_新词4x2配图提示词.txt")
        prompt_path.write_text(prompt_text, encoding="utf-8")
        prompt_file = str(prompt_path)

    return {
        "output": str(output_html),
        "books": len(clean_books),
        "units": total_units,
        "words": len(all_word_objs),
        "audio_clips": len(trimmed_audio),
        "illustrated_words": len(trimmed_word_art),
        "emblem_fallback_words": len(missing_word_objs),
        "missing_words": [o["word"] for o in missing_word_objs],
        "sheet_prompt_file": prompt_file,
        "size_mb": round(output_html.stat().st_size / (1024 * 1024), 2),
    }
