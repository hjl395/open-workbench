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
$commandLine = "`"$NodePath`" `"$ServerPath`" --production --port 4176"
$result = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $commandLine }
if ($result.ReturnValue -ne 0) {
  throw "Failed to start workbench process: Win32 error $($result.ReturnValue)"
}

"[$(Get-Date -Format o)] Started operations workbench (PID $($result.ProcessId))" | Add-Content -LiteralPath $LogPath -Encoding UTF8
for ($attempt = 0; $attempt -lt 10; $attempt += 1) {
  Start-Sleep -Seconds 1
  if (Get-NetTCPConnection -LocalPort 4176 -State Listen -ErrorAction SilentlyContinue) {
    exit 0
  }
}

throw "Workbench process started but port 4176 did not become ready"
