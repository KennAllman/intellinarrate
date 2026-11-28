param([switch]$Reinstall, [switch]$Remote, [switch]$Benchmark)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$state = Join-Path $env:LOCALAPPDATA 'IntelliNarrate'
New-Item -ItemType Directory -Force $state | Out-Null
$python = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (!(Test-Path $python)) {
  py -3.12 -m venv .venv
  if ($LASTEXITCODE -ne 0) { throw 'Install Python 3.12 first.' }
}
$stamp = Join-Path $PSScriptRoot '.venv\ive-install.txt'
$hash = (Get-FileHash requirements.txt -Algorithm SHA256).Hash
$installed = if (Test-Path $stamp) { (Get-Content $stamp -Raw).Trim() } else { '' }
if ($Reinstall -or $hash -ne $installed) {
  & $python -m pip install --upgrade pip
  if ($LASTEXITCODE -ne 0) { throw 'pip upgrade failed' }
  if (Get-Command nvidia-smi -ErrorAction SilentlyContinue) {
    & $python -m pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu128
    if ($LASTEXITCODE -ne 0) { throw 'CUDA PyTorch installation failed' }
  }
  & $python -m pip install -r requirements.txt
  if ($LASTEXITCODE -ne 0) { throw 'Voice engine installation failed' }
  Set-Content -Path $stamp -Value $hash
}
if ($Remote -and !$env:IVE_TOKEN) {
  $secret = Join-Path $state 'remote-token.dpapi'
  if (Test-Path $secret) {
    $secure = Get-Content $secret | ConvertTo-SecureString
  } else {
    $token = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
    $secure = ConvertTo-SecureString $token -AsPlainText -Force
    $secure | ConvertFrom-SecureString | Set-Content $secret
  }
  $credential = New-Object System.Management.Automation.PSCredential ('ive', $secure)
  $env:IVE_TOKEN = $credential.GetNetworkCredential().Password
}
if ($Benchmark) {
  & $python benchmark.py
  if ($LASTEXITCODE -ne 0) { throw 'Narration benchmark failed. Review the output.' }
  exit
}
Write-Host 'IntelliNarrate: http://localhost:8765'
Write-Host 'Keep this window running. The first narration downloads and initializes the model.'
if ($Remote) {
  Write-Host 'Private remote mode enabled. Use a private HTTPS proxy; do not publish the service.'
  Write-Host 'Keep this token private. Enter it in IntelliNarrate settings:'
  Write-Host $env:IVE_TOKEN
}
& $python server.py
