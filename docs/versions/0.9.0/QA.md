# 0.9.0-dev.1 QA

[中文](QA.zh-CN.md) · [Parity](PARITY.md) · [Plan](PLAN.md)

The Windows development build uses Tauri 2 and system WebView2 with the existing UI and Node service. Mac remains native.

Isolated tests cover identical UI assets, preferences import, legacy data preservation, reset consent off and backend messaging. Native checks exercise five service entries, capsule, strip, DPAPI and tray restore. Windows 11 taskbar, system notifications, mixed DPI, sleep and live account sessions remain open. Review each parity row before release.
