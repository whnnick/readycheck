# ReadyCheck for Windows

[简体中文](WINDOWS.zh-CN.md) · [Windows QA](WINDOWS_QA.md) · [Version channels](../README.md#choose-your-version)

**0.8.2** The Windows taskbar strip shares Quick Display with the desktop capsule. Windows adds app and tray icons. Both clients support background launch at login and show Codex usage and hourly consumption in the popover. Both platforms add Tripo Studio web credits. [Functional checks](versions/0.8.2/QA.md)

Extract and run ReadyCheck.exe. Connect and select services in Overview. Settings controls the capsule, always-on-top and Codex period. Minimal migrates to Capsule and Detailed stays available. Open the tray menu to restore hidden services. Hover to preview, click to pin, press Escape to collapse or drag near a screen edge to snap.

## Current versions

- Current stable download is **0.8.2**. Use the [download table](../README.md#choose-your-version).
- The source tag and both installer assets are published with 0.8.2.
- Windows-runner check/smoke/UI-smoke and a native Electron loopback-proxy test passed. The reported OAuth 403 machine remains unavailable for real-account reproduction. [CI evidence](https://github.com/whnnick/readycheck/actions/runs/42935175540).

## Use the portable package

1. Download a published Windows x64 ZIP and extract it fully.
2. Run `ReadyCheck-win32-x64\ReadyCheck.exe`.
3. Complete Codex OAuth in the browser, then refresh. A missing token/account, failed request or invalid response keeps quota percentages unavailable.

Credentials use Electron safeStorage encrypted persistence. The existing client includes quota refresh, account state, local history, reminders, tray controls and Capsule/Detailed Widget modes. No model-generation request is used to test a connection.

OAuth/usage requests use Electron system networking. A reported OAuth token-request **403 remains unverified on the affected Windows environment**; browser access alone does not establish that the app uses the same network route. See [Windows QA](WINDOWS_QA.md) before treating the issue as fixed.

## Build from source

Use Node.js **22.12–24** (the packaging script currently validates with 24):

```bash
cd apps/windows
npm ci
npm run check
npm run smoke
npm run smoke:ui
npm start
```

From the repository root, package with:

```bash
scripts/package_windows_portable.sh
```

If the system Node is newer, set `READYCHECK_NODE_BIN` to a compatible executable. The script produces `dist/windows/ReadyCheck-<version>-windows-x64-portable.zip`, verifies it, and removes the intermediate application directory. There is no Windows installer in this distribution flow.

Real-device tray, drag/always-on-top, OAuth callback, refresh, notification and encrypted-storage checks remain in the [black-box guide](WINDOWS_QA.md). Current Mac results do not cover these Windows paths.
