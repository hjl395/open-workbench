$ErrorActionPreference = "Stop"

$WorkbenchRoot = Split-Path -Parent $PSScriptRoot
$NodePath = "C:\Program Files\nodejs\node.exe"
$ServerPath = Join-Path $WorkbenchRoot "server.mjs"
$LogDirectory = Join-Path $WorkbenchRoot "logs"
$LogPath = Join-Path $LogDirectory "startup.log"

$listener = Get-NetTCPConnection -LocalPort 4176 -State Listen -ErrorAction SilentlyContinue
if ($listener) {
  exit 0
}

if (-not (Test-Path -LiteralPath $NodePath)) {
  throw "Node.js not found: $NodePath"
}

New-Item -ItemType Directory -Path $LogDirectory -Force | Out-Null
$process = Start-Process -FilePath $NodePath -ArgumentList @($ServerPath, "--production", "--port", "4176") -WindowStyle Hidden -PassThru

"[$(Get-Date -Format o)] Started operations workbench (PID $($process.Id))" | Add-Content -LiteralPath $LogPath -Encoding UTF8
for ($attempt = 0; $attempt -lt 10; $attempt += 1) {
  Start-Sleep -Seconds 1
  if (Get-NetTCPConnection -LocalPort 4176 -State Listen -ErrorAction SilentlyContinue) {
    exit 0
  }
}

throw "Workbench process started but port 4176 did not become ready"
