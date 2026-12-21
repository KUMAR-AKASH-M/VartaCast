#!/usr/bin/env python3
"""Transcribe an audio file locally with faster-whisper.

Prints a JSON array of {"text", "start", "end"} segments (timestamps in ms)
to stdout only. All errors and diagnostics are written to stderr with a
non-zero exit code.

Environment variables:
  WHISPER_MODEL     Model name or local path (default: "small")
  WHISPER_LANGUAGE  Optional ISO language code (empty / unset = auto-detect)
"""

import argparse
import contextlib
import json
import os
import sys


def parse_args():
    parser = argparse.ArgumentParser(
        description="Transcribe an audio file locally using faster-whisper."
    )
    parser.add_argument("audio_path", help="Path to the input audio file.")
    return parser.parse_args()


def main():
    args = parse_args()
    audio_path = args.audio_path

    if not audio_path or not os.path.isfile(audio_path):
        print(f"Error: audio file not found: {audio_path}", file=sys.stderr)
        return 1

    model_name = (os.environ.get("WHISPER_MODEL") or "small").strip() or "small"
    raw_language = (os.environ.get("WHISPER_LANGUAGE") or "").strip()
    language = None if not raw_language or raw_language.lower() == "auto" else raw_language

    # Prevent progress bars or stray library prints from polluting stdout.
    os.environ.setdefault("HF_HUB_DISABLE_PROGRESS_BARS", "1")
    os.environ.setdefault("HF_HUB_DISABLE_XET", "1")

    try:
        with contextlib.redirect_stdout(sys.stderr):
            from faster_whisper import WhisperModel
    except ImportError as exc:
        print(
            "Error: faster-whisper is not installed. "
            "Install server requirements with: pip install -r server/requirements.txt "
            f"({exc})",
            file=sys.stderr,
        )
        return 1

    try:
        with contextlib.redirect_stdout(sys.stderr):
            model = WhisperModel(model_name, device="cpu", compute_type="int8")
            transcribe_kwargs = {"vad_filter": True}
            if language is not None:
                transcribe_kwargs["language"] = language
            segments_iter, _info = model.transcribe(audio_path, **transcribe_kwargs)

            results = []
            for seg in segments_iter:
                text = (seg.text or "").strip()
                if not text:
                    continue
                start_ms = max(0, int(round(float(seg.start) * 1000)))
                end_ms = max(start_ms, int(round(float(seg.end) * 1000)))
                results.append({"text": text, "start": start_ms, "end": end_ms})
    except Exception as exc:
        print(f"Error: transcription failed: {exc}", file=sys.stderr)
        return 1

    sys.stdout.write(json.dumps(results, ensure_ascii=False) + "\n")
    sys.stdout.flush()
    return 0


if __name__ == "__main__":
    sys.exit(main())
