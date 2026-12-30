# 0.9.0-dev.2 PLAN

[中文](PLAN.zh-CN.md) · [Parity](PARITY.md) · [QA](QA.md)

The Windows development build uses Tauri 2 and system WebView2 with the existing UI and Node service. Mac remains native.

Quit the old version, extract all files and run ReadyCheck.exe on Windows x64 with WebView2 Runtime installed. First launch copies settings and local history. The separate profile uses Windows DPAPI and independent Muse and Tripo WebView2 stores. Reconnect Codex, DeepSeek and web accounts and opt into automatic redemption again if desired. To roll back, exit the new app and start the old version.

Build on Windows with Node 24, Rust MSVC and PowerShell 7 via scripts/package_windows_tauri.ps1 from the repository root.
