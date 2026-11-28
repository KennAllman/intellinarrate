# IntelliNarrate Voice Engine (IVE) — Beta 13.0

IVE runs Qwen3-TTS 1.7B CustomVoice on your computer. Speech synthesis is performed locally, not by Google or an external narration API. The initial installation/model download requires internet. CPU inference is supported but may be too slow for continuous narration; a compatible NVIDIA GPU is recommended. No voice is substituted automatically. Serena is the default original independent profile; Aiden and Ryan are native-English alternatives. These are not Google Kore/Puck clones.

## Windows (gaming PC)
1. Install Python 3.12 and current NVIDIA drivers if applicable.
2. Download or clone this repository.
3. Open PowerShell in the repository root and run:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\ive\start-windows.ps1
   ```
4. Open http://localhost:8765. The reader selects IVE on a new local browser profile. The first narration loads/downloads the model. Preview the voice before preparing a long document.

The server remains available while the computer is awake and running. Previously generated passages are kept in ~/.intellinarrate/audio (or IVE_CACHE). The browser separately caches audio and progress. Clear the server cache by deleting its audio directory only when the server is stopped. The model and cache require disk space.

## macOS/Linux or manual setup
From the repository root:
```sh
python3.12 -m venv ive/.venv
source ive/.venv/bin/activate
pip install -r ive/requirements.txt
python ive/server.py
```
Install the appropriate GPU-enabled PyTorch build for your hardware before installing the requirements. CPU is the default when CUDA is unavailable; Apple GPU acceleration is not validated.

## iPhone / original website
Use a private HTTPS connection to the computer (for example, Tailscale Serve, not public Funnel). Before starting the server, set IVE_TOKEN to a strong private random token. On Windows PowerShell:
```powershell
$env:IVE_TOKEN = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
$env:IVE_TOKEN
powershell -ExecutionPolicy Bypass -File .\ive\start-windows.ps1
```
Keep that token private and retain it securely if you want to reuse it on subsequent starts. With the PC and phone on the same private Tailscale network, use Tailscale Serve to proxy HTTPS to http://127.0.0.1:8765; its private HTTPS URL is your voice server. Do not expose port 8765 to the public internet.

On the existing IntelliNarrate website, open Settings, select IntelliNarrate · independent expressive, paste the private HTTPS origin and access token, and press Check voice server. The website retains its existing local document library and progress. The token is not persisted by the reader; enter it again after a full reload. The original Google voice remains selectable but is never an automatic fallback. The server origin is saved. If you instead open the private server's reader directly, it uses a separate browser library; export/import a library backup to migrate.

## Playback
Use Preview voice to test. Play generates and caches the current passage and prepares the next. Playback troubleshooting → Prepare next passages prepares the remaining document when IVE is selected; cancellation stops scheduling new passages. Reopening the same text/settings reuses cached server audio. There is no third-party request quota, but hardware, disk, network, model latency, and power availability remain real constraints. Continuous real-time delivery requires benchmarking on the host. The read-along's word timing remains estimated.

## Validation
```sh
cd ive
python -m unittest test_server.py
```
The test substitutes a deterministic fake model to verify WAV generation, cache reuse, distinct speaker cache keys, and instruction isolation. It does not establish natural voice quality or GPU throughput. Run actual Preview voice and a long document on the target host to validate those separately.

## Repeatable startup and real-model verification
Windows: the launcher installs dependencies only on first run or when requirements change. Use the benchmark mode to generate four actual WAV samples (including academic citations) and a JSON report of synthesis speed and cache latency:

```powershell
powershell -ExecutionPolicy Bypass -File .\ive\start-windows.ps1 -Benchmark
```

To start with a private remote-access token stored in your Windows user profile using Windows DPAPI encryption:

```powershell
powershell -ExecutionPolicy Bypass -File .\ive\start-windows.ps1 -Remote
```

This does not expose the server to the public internet. Set up an authenticated private HTTPS proxy separately; keep your token private. For regression tests, install httpx and run `python -m unittest test_server.py test_reliability.py` from the ive directory, and run `node docs/test-ive-transport.mjs` from the repository root. The full-document regression test processes and replays 446 synthetic passages using a fake speech model; it does not measure real speech synthesis quality or GPU performance.
