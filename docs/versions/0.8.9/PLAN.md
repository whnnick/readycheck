# ReadyCheck 0.8.9

[Plan](PLAN.md) · [QA](QA.md) · [Parity](PARITY.md) · [Retention](RETENTION.md) · [Notes](RELEASE_NOTES.md)

The Windows desktop capsule and taskbar strip start independently. Failed components retry while the main window and tray remain available. Window creation now allows 30 seconds. Local startup logs omit account data. Mac features and settings are unchanged.

RC18, RC19 and RC23. In addition to launch, relocation, login and cleanup, inject widget delays of 16 and 32 seconds and reject the first strip creation. Check tray and main window requests while waiting, strip recovery and reuse of a late window after timeout. Component retries back off independently from 1 to 2 to 4 seconds up to 30 seconds, stopping on quit.

Local diagnostics in `%APPDATA%\com.readycheck.app\state-v2\startup.log` record UTC time, fixed component and event names, elapsed milliseconds or exit code. One rotated copy is retained, up to 32 KiB per file. No upload.
