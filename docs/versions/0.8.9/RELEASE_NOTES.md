# ReadyCheck 0.8.9

The Windows desktop capsule and taskbar strip start independently. Failed components retry while the main window and tray remain available. Window creation now allows 30 seconds. Local startup logs omit account data. Mac features and settings are unchanged.

Local diagnostics in `%APPDATA%\com.readycheck.app\state-v2\startup.log` record UTC time, fixed component and event names, elapsed milliseconds or exit code. One rotated copy is retained, up to 32 KiB per file. No upload.

Windows x64 requires WebView2. Quit from the tray, extract the entire ZIP, keep the service folder and run ReadyCheck.exe once from the new location. The same Windows user keeps the 0.8.8 browser profiles. Expired sessions and first migration from Electron require sign-in.

Mac requires Apple silicon and macOS 14 or later. Drag the app from the DMG into Applications. This build is self-signed without Apple notarization.

[QA](QA.md) · [Parity](PARITY.md)
