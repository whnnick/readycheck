# ReadyCheck for Windows

[简体中文](WINDOWS.zh-CN.md) · [Windows QA](WINDOWS_QA.md) · [Version channels](../README.md#choose-your-version)

The 0.8.9 release uses Tauri 2 and system WebView2. Quit the previous app before extraction and launch. When migrating from Electron, preferences and history are copied. Reconnect credentials and web accounts once. [0.8.9](versions/0.8.9/PLAN.md)

Local diagnostics in `%APPDATA%\com.readycheck.app\state-v2\startup.log` record UTC time, fixed component and event names, elapsed milliseconds or exit code. One rotated copy is retained, up to 32 KiB per file. No upload.

[0.8.9 upgrade and recovery](versions/0.8.9/PLAN.md) · [Device checks](versions/0.8.9/QA.md)

Extract and run ReadyCheck.exe. Connect and select services in Overview. Settings controls the capsule, always-on-top and Codex period. Minimal migrates to Capsule and Detailed stays available. Open the tray menu to restore hidden services. Hover to preview, click to pin, press Escape to collapse or drag near a screen edge to snap.

Build on Windows x64 with WebView2 Runtime, Visual Studio C++ build tools, Windows SDK, Rust MSVC, Node 24 and PowerShell 7. New credentials use DPAPI. Web accounts use separate WebView2 profiles. The local Node service handles authorization and usage requests.

```powershell
cd apps/windows
npm ci
npm run check
npm run check:tauri
npm run package:win
```

`dist/windows/ReadyCheck-<version>-windows-x64-portable.zip` → `ReadyCheck-win32-x64/ReadyCheck.exe`

Windows x64 requires WebView2. Quit from the tray, extract the entire ZIP, keep the service folder and run ReadyCheck.exe once from the new location. The same Windows user keeps the 0.8.7 browser profiles. Expired sessions and first migration from Electron require sign-in.

[QA](versions/0.8.9/QA.md) · [Windows QA](WINDOWS_QA.md)
