# Windows 0.8.1-dev.1 functional checks

[简体中文](QA.zh-CN.md) · [Windows guide](../../WINDOWS.md)

The goal is parity with the Mac 0.8.0 Quick Display and common controls. The public stable build remains 0.8.0.

| Requirement | Evidence |
| --- | --- |
| Capsule layout | Rendered Codex 38% 5h, Muse 70% 7d and DeepSeek 6.72 CNY in order. Claude appears second when connected and disappears on sign-out. |
| Interaction | Isolated Electron checks cover four navigation pages, hover, pin, Escape, hide all and restore. Geometry tests cover negative display coordinates and edge snapping. |
| Connections | Synthetic checks cover Muse origin, failed DeepSeek replacement and disconnect, Claude samples and identity changes. Claude requires local claude.exe. Disconnect stops monitoring locally. |
| Alerts and history | Checked separate Codex account files, low and recovery cycles, per-currency DeepSeek limits and duplicate suppression. Unattributed history stays untouched. |
| Partial | Overview, Usage, Notifications and Settings are available. The detailed card and trends focus on Codex. |
| Open | Automatic reset credit spending, DeepSeek consumption charts and full localization remain outstanding. |

Run npm run check, npm run smoke, npm run smoke:ui and npm run smoke:capsule in apps/windows. Rendering used Electron on macOS and synthetic readings.

Release gates on Windows 10/11 x64 include ZIP launch, mixed-DPI dragging and restart persistence, native alerts, startup, real connections and sign-out for all four providers, Claude console launch and exit, and upgrade preference retention.
