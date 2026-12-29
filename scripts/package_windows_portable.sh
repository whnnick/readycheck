#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "${OS:-}" != Windows_NT ]]; then
    echo "Build on Windows x64 with PowerShell 7, Rust MSVC and Node 24, or use Windows WebView2 parity CI." >&2
    exit 1
fi
exec pwsh -NoProfile -File scripts/package_windows_tauri.ps1
