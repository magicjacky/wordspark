#!/usr/bin/env python3
"""Build WordQuest 2.0 (魔法单词大冒险) single-file offline HTML with:
- 48 original hand-painted storybook word illustrations (PEP Grade 5 Units 1–3)
- Sunlit & Starry Night Ghibli battle arenas
- 3 selectable 2-pose animated heroes (Mia, Max, Ollie) & 4 cute word monsters
- 192 embedded offline Neural TTS MP3 clips (US, UK, Example Sentence, Chinese Dictation)
"""
from __future__ import annotations

import base64
import json
import sys
from pathlib import Path

ROOT = Path(r"D:\公众号\WordSpark-Skill")
sys.path.insert(0, str(ROOT))

from engine.audio_synth import VOICE_PRESETS, _cache_key, synthesize_audio_bank


def build_flagship() -> Path:
    g5 = json.loads((ROOT / "data" / "pep_g5.json").read_text(encoding="utf-8"))
    units = g5["units"][:3]  # Units 1, 2, 3 = 48 fully illustrated words!

    # Populate dictation_zh matching parser conventions so we hit existing TTS cache 100%
    for u in units:
        for w in u["words"]:
            if not w.get("dictation_zh"):
                m = str(w.get("meaning", "")).split("；")[0].split(";")[0].strip()
                w["dictation_zh"] = m

    pack = {
        "books": [{
            "id": "wordquest_pep_g5",
            "title": "人教版 PEP 五年级英语（上册 · 绘本冒险版）",
            "units": units,
        }]
    }

    cache_dir = ROOT / "work" / "tts_cache"
    raw_bank = synthesize_audio_bank(pack, cache_dir=cache_dir, include_uk=True, include_example=True, include_zh=True)

    # Remap audio clips to clean lowercase keys expected by WordQuest app.js (`us:word`, `uk:word`, `ex:word`, `zh:word`)
    wq_audio: dict[str, str] = {}
    for u in units:
        for w in u["words"]:
            wl = w["word"].lower()
            if w.get("audio_us") in raw_bank:
                wq_audio[f"us:{wl}"] = "data:audio/mpeg;base64," + raw_bank[w["audio_us"]]
            if w.get("audio_uk") in raw_bank:
                wq_audio[f"uk:{wl}"] = "data:audio/mpeg;base64," + raw_bank[w["audio_uk"]]
            if w.get("audio_ex") in raw_bank:
                wq_audio[f"ex:{wl}"] = "data:audio/mpeg;base64," + raw_bank[w["audio_ex"]]
            if w.get("audio_zh") in raw_bank:
                wq_audio[f"zh:{wl}"] = "data:audio/mpeg;base64," + raw_bank[w["audio_zh"]]

    art = json.loads((ROOT / "assets" / "game_art" / "game_art_manifest.json").read_text(encoding="utf-8"))

    wq_data = {
        "id": "wordquest_pep_g5_v2",
        "title": "人教版 PEP 五年级英语 · 魔法单词大冒险",
        "units": [
            {
                "id": u["id"],
                "title": u["title"],
                "topic": u["topic"],
                "words": [
                    {
                        "word": w["word"],
                        "ipa": w.get("ipa", ""),
                        "pos": w.get("pos", ""),
                        "syllables": w.get("syllables", [w["word"]]),
                        "meaning": w.get("meaning", ""),
                        "example_en": w.get("example_en", ""),
                        "example_zh": w.get("example_zh", ""),
                        "tip": w.get("tip", ""),
                    }
                    for w in u["words"]
                ],
            }
            for u in units
        ],
    }

    tpl = (ROOT / "assets" / "wordquest" / "template.html").read_text(encoding="utf-8")
    css = (ROOT / "assets" / "wordquest" / "styles.css").read_text(encoding="utf-8")
    js = (ROOT / "assets" / "wordquest" / "app.js").read_text(encoding="utf-8")

    html_out = (
        tpl.replace("__PAGE_TITLE__", "WordQuest · 魔法单词大冒险（人教版PEP五年级绘本互动版）")
        .replace("__WORKBENCH_TITLE__", "魔法单词大冒险 · 小学五年级")
        .replace("__INLINE_CSS__", css)
        .replace("__WQ_DATA_JSON__", json.dumps(wq_data, ensure_ascii=False))
        .replace("__WQ_ART_JSON__", json.dumps(art, ensure_ascii=False))
        .replace("__WQ_AUDIO_JSON__", json.dumps(wq_audio, ensure_ascii=False))
        .replace("__INLINE_JS__", js)
    )

    out_path = ROOT / "releases" / "WordQuest-魔法单词大冒险-五年级绘本互动版.html"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(html_out, encoding="utf-8")
    mb = out_path.stat().st_size / (1024 * 1024)
    print(f"WORDQUEST_BUILT: {out_path} ({mb:.2f} MB) | {len(units)} units | {sum(len(u['words']) for u in units)} words | {len(wq_audio)} audio clips | {len(art['words'])} illustrations")
    return out_path


if __name__ == "__main__":
    build_flagship()
