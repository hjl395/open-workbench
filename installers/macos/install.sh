#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 20+ is required. Install it from https://nodejs.org/ and rerun this script." >&2
  exit 1
fi
MAJOR="$(node --version | sed 's/^v//' | cut -d. -f1)"
if [ "$MAJOR" -lt 20 ]; then echo "Node.js 20+ is required." >&2; exit 1; fi
echo "Open Workbench is ready."
echo "Run: cd '$ROOT' && npm start"
echo "Optional tools will be checked in the setup screen."
