$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..\..")
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js 20+ is required. Install it from https://nodejs.org/ and rerun this script." }
$major = [int]((& node --version).TrimStart("v").Split(".")[0])
if ($major -lt 20) { throw "Node.js 20+ is required." }
Write-Host "Open Workbench is ready."
Write-Host "Run: cd '$root'; npm start"
Write-Host "Optional tools will be checked in the setup screen."
