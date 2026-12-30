# ReadyCheck Windows

[中文](../../docs/WINDOWS.zh-CN.md) · [Windows notes](../../docs/WINDOWS.md) · [Parity](../../docs/PARITY.md) · [Migration QA](../../docs/versions/0.8.7/QA.md)

Tauri 2 hosts the main window, capsule, taskbar strip, tray and separate Muse and Tripo login windows on WebView2. The local Node 24 service runs the same quota, history, OAuth, Claude CLI, alerts and automation modules. It communicates over inherited pipes. The portable package includes Node, with no Electron or bundled Chromium. Electron remains a development dependency for regression comparisons.

## Build on Windows x64

Install WebView2 Runtime, Visual Studio C++ build tools with a Windows SDK, Rust stable MSVC, PowerShell 7 and Node 24. Run the following in this directory.

```powershell
npm ci
npm run check
npm run check:tauri
npm start
```

Use `npm run package:win` to build the portable ZIP without launching. Keep the executable and service directory together. See the [migration plan](../../docs/versions/0.8.7/PLAN.md) before testing with a real account.

## Runtime boundaries

- The local renderer uses the same API declaration as the reference app. Only local ReadyCheck pages can call the service bridge.
- Windows DPAPI stores newly authorized credentials under the signed-in Windows user. WebView2 has independent profiles for the two web providers.
- The shell compiles the frontend into ReadyCheck.exe. Run `node host/prepare.cjs` before invoking Cargo directly.
- The Windows CI smoke build uses disposable synthetic data. Only the subsequent build without the smoke feature is archived.
