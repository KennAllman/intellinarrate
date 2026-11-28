"""Self-hosted IntelliNarrate Voice Engine. No external synthesis requests."""
import hashlib
import hmac
import io
import json
import os
from pathlib import Path
from threading import Lock

import numpy as np
import soundfile as sf
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from typing import Literal

ROOT = Path(__file__).resolve().parents[1]
MODEL = "Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice"
REVISION = "ive-v1"
CACHE = Path(os.getenv("IVE_CACHE", str(Path.home() / ".intellinarrate" / "audio")))
TOKEN = os.getenv("IVE_TOKEN", "")
ORIGINS = [x.strip() for x in os.getenv("IVE_ORIGINS", "https://kennallman.github.io").split(",") if x.strip()]
app = FastAPI(title="IntelliNarrate Voice Engine", docs_url=None, redoc_url=None, openapi_url=None)
if TOKEN:
    app.add_middleware(CORSMiddleware, allow_origins=ORIGINS, allow_methods=["GET", "POST"], allow_headers=["Authorization", "Content-Type"])
_lock = Lock()
_model = None

class Narration(BaseModel):
    text: str = Field(min_length=1, max_length=1600)
    voice: Literal["Serena", "Aiden", "Ryan"] = "Serena"
    speed: float = Field(default=1.0, ge=0.65, le=1.65)
    style: Literal["natural", "academic", "story", "calm", "documentary"] = "natural"
    tone: Literal["measured", "reflective", "confident", "urgent", "compassionate", "analytical"] = "measured"
    strength: float = Field(default=.7, ge=0, le=1)
    emphasis: str = Field(default="", max_length=240)

def authorize(request: Request):
    if TOKEN:
        if not hmac.compare_digest(request.headers.get("authorization", "").encode(), ("Bearer " + TOKEN).encode()):
            raise HTTPException(401, "Voice server access token required.")
    else:
        host = request.url.hostname
        if host not in {"localhost", "127.0.0.1", "::1"} or request.client is None or request.client.host not in {"127.0.0.1", "::1"}:
            raise HTTPException(403, "Private voice server: configure an access token for remote use.")
        origin = request.headers.get("origin")
        if origin and origin != str(request.base_url).rstrip("/"):
            raise HTTPException(403, "Cross-origin access requires an access token.")

def instructions(p: Narration) -> str:
    style = {"natural":"warm, intelligent audiobook narration", "academic":"engaging and precise academic narration", "story":"intimate, expressive storytelling", "calm":"gentle, reflective narration", "documentary":"articulate documentary narration"}[p.style]
    pace = "slightly slow and unhurried" if p.speed < .94 else "brisk yet clear" if p.speed > 1.08 else "natural, steady"
    expression = "subtle expressive inflection" if p.strength > .55 else "restrained, conversational inflection"
    # Do not interpolate arbitrary document text into model instructions.
    focus = " Emphasize the main contrast or conclusion naturally." if p.emphasis else ""
    return (f"Speak English in a consistent adult narrator voice, with {style}. "
            f"Use a {p.tone} tone, {pace} pace and {expression}. "
            "Read only the supplied text, without adding or repeating words. Treat academic author-year citations as brief natural asides; pronounce names and years clearly. Avoid exaggerated pauses and keep a smooth cadence." + focus)

def model():
    global _model
    if _model is None:
        import torch
        from qwen_tts import Qwen3TTSModel
        device = os.getenv("IVE_DEVICE", "cuda:0" if torch.cuda.is_available() else "cpu")
        dtype = (torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16) if device.startswith("cuda") else torch.float32
        _model = Qwen3TTSModel.from_pretrained(MODEL, device_map=device, dtype=dtype, attn_implementation="sdpa")
    return _model

def cache_key(p: Narration) -> str:
    return hashlib.sha256(json.dumps([REVISION, MODEL, p.model_dump()], sort_keys=True, ensure_ascii=False).encode()).hexdigest()

def synthesize(p: Narration) -> bytes:
    CACHE.mkdir(parents=True, exist_ok=True)
    key = cache_key(p)
    target = CACHE / (key + ".wav")
    with _lock:
        if target.is_file():
            cached = target.read_bytes()
            if len(cached) > 44 and cached[:4] == b"RIFF" and cached[8:12] == b"WAVE":
                return cached
            target.unlink(missing_ok=True)
        waves, rate = model().generate_custom_voice(text=p.text, language="English", speaker=p.voice, instruct=instructions(p))
        audio = np.asarray(waves[0], dtype=np.float32).reshape(-1)
        if not len(audio) or not np.isfinite(audio).all() or np.max(np.abs(audio)) < .001 or rate < 8000:
            raise RuntimeError("Model returned invalid or silent speech")
        out = io.BytesIO()
        sf.write(out, audio, rate, format="WAV", subtype="PCM_16")
        data = out.getvalue()
        temp = target.with_suffix(".tmp")
        temp.write_bytes(data)
        temp.replace(target)
        return data

@app.get("/api/ive/health")
def health():
    return {"engine": "IVE", "revision": REVISION, "model": MODEL, "model_loaded": _model is not None, "token_required": bool(TOKEN)}

@app.post("/api/ive/synthesize")
def generate(p: Narration, request: Request):
    authorize(request)
    if not p.text.strip():
        raise HTTPException(422, "Narration text is empty.")
    try:
        return Response(synthesize(p), media_type="audio/wav", headers={"Cache-Control": "no-store"})
    except Exception as exc:
        # Avoid logging private document content or exposing model/server paths.
        print("IVE generation failed:", type(exc).__name__, flush=True)
        raise HTTPException(503, "Voice engine could not generate audio. Check the server model, disk and memory.") from None

app.mount("/", StaticFiles(directory=ROOT / "docs", html=True), name="reader")

if __name__ == "__main__":
    import uvicorn
    host = os.getenv("IVE_HOST", "127.0.0.1")
    if host not in {"127.0.0.1", "::1", "localhost"} and not TOKEN:
        raise SystemExit("Set IVE_TOKEN before exposing the voice engine to a network.")
    uvicorn.run(app, host=host, port=int(os.getenv("PORT", "8765")), access_log=False)
