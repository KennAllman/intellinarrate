$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (!(Test-Path '.venv\Scripts\python.exe')) { py -3.12 -m venv .venv; if ($LASTEXITCODE -ne 0) { throw 'Install Python 3.12 first.' } }
$python = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
& $python -m pip install --upgrade pip
if ($LASTEXITCODE -ne 0) { throw 'pip upgrade failed' }
if (Get-Command nvidia-smi -ErrorAction SilentlyContinue) {
  & $python -m pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu128
  if ($LASTEXITCODE -ne 0) { throw 'CUDA PyTorch installation failed' }
}
& $python -m pip install -r requirements.txt
if ($LASTEXITCODE -ne 0) { throw 'Voice engine installation failed' }
Write-Host 'Open http://localhost:8765 in your browser. First narration downloads the model.'
& $python server.py
