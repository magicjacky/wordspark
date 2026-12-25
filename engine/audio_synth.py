"""Offline Edge-TTS audio synthesizer with local SHA-256 cache and compact MP3 compression."""

from __future__ import annotations

import asyncio
import base64
import hashlib
import shutil
import subprocess
from pathlib import Path
from typing import Any


VOICE_PRESETS = {
    "us": "en-US-JennyNeural",
    "uk": "en-GB-SoniaNeural",
    "zh": "zh-CN-XiaoxiaoNeural",
}


def _cache_key(voice: str, text: str, rate: str = "+0%") -> str:
    raw = f"{voice}|{rate}|{text.strip()}".encode("utf-8")
    return hashlib.sha256(raw).hexdigest()[:20]


def _transcode_compact_mp3(src_mp3: Path, dst_mp3: Path, ffmpeg_bin: str | None) -> None:
    """Compress Edge-TTS MP3 to lightweight 24kbps 22.05kHz mono MP3 for fast single-file HTML."""
    if not ffmpeg_bin:
        shutil.copy2(src_mp3, dst_mp3)
        return
    tmp = dst_mp3.with_suffix(".tmp.mp3")
    cmd = [
        ffmpeg_bin,
        "-y",
        "-loglevel",
        "error",
        "-i",
        str(src_mp3),
        "-ac",
        "1",
        "-ar",
        "22050",
        "-b:a",
        "24k",
        str(tmp),
    ]
    res = subprocess.run(cmd, capture_output=True)
    if res.returncode == 0 and tmp.exists() and tmp.stat().st_size > 250:
        tmp.replace(dst_mp3)
    else:
        if tmp.exists():
            tmp.unlink(missing_ok=True)
        shutil.copy2(src_mp3, dst_mp3)


async def _synth_one(
    sem: asyncio.Semaphore,
    voice: str,
    text: str,
    cache_dir: Path,
    ffmpeg_bin: str | None,
    rate: str = "+0%",
    retries: int = 4,
) -> tuple[str, Path]:
    import edge_tts

    key = _cache_key(voice, text, rate)
    compact_path = cache_dir / f"{key}.mp3"
    if compact_path.exists() and compact_path.stat().st_size > 250:
        return key, compact_path

    raw_path = cache_dir / f"{key}.raw.mp3"
    async with sem:
        last_err: Exception | None = None
        for attempt in range(retries):
            try:
                comm = edge_tts.Communicate(text=text.strip(), voice=voice, rate=rate)
                await comm.save(str(raw_path))
                if raw_path.exists() and raw_path.stat().st_size > 250:
                    _transcode_compact_mp3(raw_path, compact_path, ffmpeg_bin)
                    raw_path.unlink(missing_ok=True)
                    return key, compact_path
                last_err = RuntimeError("Empty audio received from edge_tts")
            except Exception as exc:  # noqa: BLE001
                last_err = exc
            await asyncio.sleep(0.8 * (attempt + 1))
        raw_path.unlink(missing_ok=True)
        raise RuntimeError(f"Failed TTS for [{voice}] '{text}': {last_err}")


async def _run_batch(
    jobs: list[tuple[str, str, str]],
    cache_dir: Path,
    concurrency: int,
    ffmpeg_bin: str | None,
) -> dict[str, Path]:
    sem = asyncio.Semaphore(concurrency)
    tasks = [_synth_one(sem, voice, text, cache_dir, ffmpeg_bin, rate) for voice, text, rate in jobs]
    results: dict[str, Path] = {}
    done = 0
    total = len(tasks)
    for coro in asyncio.as_completed(tasks):
        key, path = await coro
        results[key] = path
        done += 1
        if done % 100 == 0 or done == total:
            print(f"[WordSpark TTS] {done}/{total} clips ready", flush=True)
    return results


def synthesize_audio_bank(
    pack: dict[str, Any],
    cache_dir: Path,
    include_uk: bool = True,
    include_example: bool = True,
    include_zh: bool = True,
    concurrency: int = 12,
    skip_audio: bool = False,
) -> dict[str, str]:
    """
    Generate compact offline MP3 base64 map keyed by audio clip id, and attach clip keys onto each word.
    Returns {clip_key: base64_mp3_string}.
    """
    cache_dir.mkdir(parents=True, exist_ok=True)
    ffmpeg_bin = shutil.which("ffmpeg")

    unique_jobs: dict[str, tuple[str, str, str]] = {}
    word_refs: list[dict[str, Any]] = []

    for book in pack.get("books", []):
        for unit in book.get("units", []):
            for w in unit.get("words", []):
                word_refs.append(w)
                us_text = w["word"]
                k_us = _cache_key(VOICE_PRESETS["us"], us_text)
                w["audio_us"] = k_us
                unique_jobs[k_us] = (VOICE_PRESETS["us"], us_text, "+0%")

                if include_uk:
                    k_uk = _cache_key(VOICE_PRESETS["uk"], us_text)
                    w["audio_uk"] = k_uk
                    unique_jobs[k_uk] = (VOICE_PRESETS["uk"], us_text, "+0%")

                if include_example and w.get("example_en"):
                    ex_text = w["example_en"]
                    k_ex = _cache_key(VOICE_PRESETS["us"], ex_text, "-5%")
                    w["audio_ex"] = k_ex
                    unique_jobs[k_ex] = (VOICE_PRESETS["us"], ex_text, "-5%")

                if include_zh and w.get("dictation_zh"):
                    zh_text = w["dictation_zh"]
                    k_zh = _cache_key(VOICE_PRESETS["zh"], zh_text, "-5%")
                    w["audio_zh"] = k_zh
                    unique_jobs[k_zh] = (VOICE_PRESETS["zh"], zh_text, "-5%")

    if skip_audio:
        return {}

    job_list = list(unique_jobs.values())
    cached_already = sum(1 for k in unique_jobs if (cache_dir / f"{k}.mp3").exists() and (cache_dir / f"{k}.mp3").stat().st_size > 250)
    print(f"[WordSpark TTS] Total unique clips: {len(job_list)} (cached: {cached_already}, to synthesize: {len(job_list) - cached_already})", flush=True)

    path_map = asyncio.run(_run_batch(job_list, cache_dir, concurrency=concurrency, ffmpeg_bin=ffmpeg_bin))

    audio_bank: dict[str, str] = {}
    for k, p in path_map.items():
        audio_bank[k] = base64.b64encode(p.read_bytes()).decode("ascii")
    return audio_bank
