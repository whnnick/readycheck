# 0.8.7

[QA](QA.md) · [Parity](PARITY.md) · [Notes](RELEASE_NOTES.md)

Windows now uses Tauri 2 and system WebView2 with the existing interface and local Node service. The taskbar strip responds to stacking changes and avoids detected player windows. Mac retains its native interface, credential service and settings.

Windows x64 requires WebView2 Runtime. Quit the old version, extract the entire ZIP into a new directory, keep the service folder and run ReadyCheck.exe. First launch imports preferences and history from Electron. Reconnect Codex, DeepSeek, Muse and Tripo Studio and opt into automatic redemption again if needed. Claude Code continues to use the local CLI. Old data stays in place for rollback.

Mac requires Apple silicon and macOS 14 or later. Open the DMG and drag the app to Applications. The app is self-signed and has no Apple notarization.
