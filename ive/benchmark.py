"""Run real-model narration benchmark on the target computer, not a mocked model."""
import argparse
import io
import json
import tempfile
import time
from pathlib import Path

import soundfile as sf
import server

SAMPLES = [
    "Educational continuity requires more than individual commitment. It requires the alignment of policies, processes, and relationships across systems.",
    "Prior research (Smith et al., 2024; Johnson and Lee, 2023) suggests that timely communication can reduce disruptions in students' educational experiences.",
    "However, a critical distinction must be made between the availability of support and the ability of young people to access that support consistently.",
    "Consider the implications of inconsistent coordination. A student's transition may require communication between multiple agencies, each with its own procedures and responsibilities."
]

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--voice", choices=["Serena", "Aiden", "Ryan"], default="Serena")
    parser.add_argument("--out", type=Path, default=Path.home() / "IntelliNarrate-benchmark")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    print("Loading the actual neural speech model; first run may download model weights.", flush=True)
    t = time.perf_counter()
    server.model()
    load_seconds = time.perf_counter() - t
    print(f"Model loaded in {load_seconds:.1f}s", flush=True)
    rows = []
    with tempfile.TemporaryDirectory() as cache:
        server.CACHE = Path(cache)
        for i, text in enumerate(SAMPLES, start=1):
            request = server.Narration(text=text, voice=args.voice, style="academic", tone="analytical")
            t = time.perf_counter()
            data = server.synthesize(request)
            elapsed = time.perf_counter() - t
            audio, rate = sf.read(io.BytesIO(data))
            duration = len(audio) / rate
            (args.out / f"sample-{i}.wav").write_bytes(data)
            t = time.perf_counter()
            replay = server.synthesize(request)
            cache_ms = (time.perf_counter() - t) * 1000
            if data != replay:
                raise RuntimeError("Cache produced different audio")
            row = {"sample": i, "generation_seconds": round(elapsed, 3), "audio_seconds": round(duration, 3), "speed_vs_realtime": round(duration / elapsed, 3), "cache_ms": round(cache_ms, 2)}
            rows.append(row)
            print(json.dumps(row), flush=True)
    ratio = sum(x["audio_seconds"] for x in rows) / max(.001, sum(x["generation_seconds"] for x in rows))
    result = {"voice": args.voice, "model": server.MODEL, "model_load_seconds": round(load_seconds, 2), "overall_speed_vs_realtime": round(ratio, 3), "samples": rows, "note": "A speed over 1x is necessary but not sufficient for uninterrupted live narration. Listen to the WAV samples to assess actual pronunciation and expressiveness."}
    (args.out / "results.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(f"Benchmark and audio samples: {args.out}", flush=True)

if __name__ == "__main__":
    main()
