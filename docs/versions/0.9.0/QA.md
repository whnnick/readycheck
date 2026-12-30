# 0.9.0-dev.2 QA

[中文](QA.zh-CN.md) · [Parity](PARITY.md) · [Plan](PLAN.md)

The Windows development build uses Tauri 2 and system WebView2 with the existing UI and Node service. Mac remains native.

Isolated tests cover identical UI assets, preferences import, legacy data preservation, reset consent off and backend messaging. Native checks exercise five service entries, capsule, strip, DPAPI and tray restore. Windows 11 taskbar, system notifications, mixed DPI, sleep and live account sessions remain open. Review each parity row before release.

## Development verification

[Windows run 52641013540](https://github.com/whnnick/readycheck/actions/runs/52641013540) exercised the packaged service with a smoke-enabled host. A synthetic reading appeared on both meters. After closing the main window, both forced-visible windows survived and a tray event restored the main view. A second process with the sign-in flag restored compact mode and decrypted a synthetic DPAPI value. This does not exercise an OS reboot, real Windows 11 Explorer stacking or provider cookies.

Mac passed 350 core and 227 app tests. Windows AUTOMATED rows cover shared logic or UI fixtures including the legacy reference runner. OPEN rows require additional native or live checks before release. The widget mode button test was added after the linked run. No real account or redemption was used.

RC19 regression check — On Windows 11, close the main window and click blank taskbar space repeatedly. Check for any hidden interval, focus change or displacement. Repeat after restarting Explorer. The CI fixture uses a substitute window and a reorder event. It does not verify Explorer behavior.
