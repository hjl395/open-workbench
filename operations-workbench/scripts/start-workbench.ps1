$ErrorActionPreference = "Stop"

$WorkbenchRoot = Split-Path -Parent $PSScriptRoot
$NodePath = "C:\Program Files\nodejs\node.exe"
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
$env:PORT = "4176"
Set-Location -LiteralPath $WorkbenchRoot

"[$(Get-Date -Format o)] Starting operations workbench" | Add-Content -LiteralPath $LogPath -Encoding UTF8
& $NodePath "server.mjs" "--production" *>> $LogPath
