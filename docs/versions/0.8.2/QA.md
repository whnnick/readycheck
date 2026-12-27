# 0.8.2 functional checks

[简体中文](QA.zh-CN.md) · [Credit requirements](PLAN.md) · [Previous Windows gaps](../0.8.1/QA.md)

| Requirement | Results and steps |
| --- | --- |
| Windows taskbar | Settings → Taskbar strip. Off by default. Shared selection and order, independent desktop visibility. A transparent window occupies detected free space on the primary bottom taskbar. Auto-hide, blocked probing or insufficient space hides the strip. Tested 150% placement math, three items and upward expansion. Verify actual z-order and changing space on Windows 11. |
| Icon and login | Nine sizes verified in the EXE. Enable launch at login in Windows Settings or Mac Settings → General. Sign out and back in. Expect selected surfaces without the main window. Native sign-in and icon caching pending. |
| Codex details | Remaining 89% and 62% correspond to 11% and 38% used. Five-minute bars show hourly consumption. Skip resets, missing readings and gaps over ten minutes. |
| Studio web credits | Partial. Open Settings → Connections on Mac or Overview → Connections & Quick Display on Windows. Sign in to Studio. Refresh manually or every minute. If detection fails, Option-click (Mac) or Alt-click (Windows) the remaining count. Repeat selection after restarting if needed. |
| Reading accuracy | Synthetic WebKit and Electron checks passed for zero, thousands separators, decimals, hidden values and plan pricing. Signed-out and ambiguous pages yield no estimate. |
| Capsule and detailed card | Windows package rendering passed with five ordered rows, hover, pin, Escape, hide all and restore. The ellipsis menu offers a 15-minute snooze. |
| Windows reset credits | Off by default. After consent, local codex.exe must match the current account. Simulations cover expiry, account changes and retries. No real credit was consumed. |
| Windows balance and language | View observed DeepSeek decreases by currency over 24 hours, 7 and 30 days, excluding top-ups and gaps over ten minutes. Check navigation and tray in both languages. |

Run swift test. In apps/windows run npm run check, npm run smoke, npm run smoke:ui and npm run smoke:capsule. Windows x64 ZIP integrity and archived source equality were checked. Interaction tests ran in Electron on macOS.

Outstanding device checks include Windows 10/11 launch, DPI, tray, notifications, startup, live connections and reset consent. On both systems the account holder should compare positive and zero Studio balances, switch workspaces, expire the session, disconnect and restart. No asset generation or credential sharing is needed.

## Upgrade and retention

All 65 source entry points in the [retention baseline](../0.3.0/FEATURE_RETENTION.md) remain present. See [prior checks](../0.8.0/QA.md). The application and settings changes affect A04, A07–08, D07, E07–08, E10, G01–06, H01, H03, H05–06, I01 and I04. Account, history and position storage are unchanged. Studio preferences are separate. The Windows strip defaults to off.

The mounted DMG signature, resources and executable were checked. The installed 0.8.2 app launched with the build directory moved aside. Local history remained visible and Muse refreshed. Keychain prompts may require local confirmation for Codex and DeepSeek. Device coverage remains partial.
