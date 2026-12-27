# Install and upgrade ReadyCheck

In **Settings → Display → Quick display**, choose Codex, Muse and DeepSeek for the aggregate capsule and the ReadyCheck menu. Automatic refresh runs every minute. [Verification](versions/0.7.3/QA.md).

[简体中文](INSTALL.zh-CN.md) · [Version channels](../README.md#choose-your-version)

## Choose a package

- macOS requires Apple silicon (arm64) and macOS 14+.
- Current stable release is **0.7.3**.
- Download the verified packages from the [README download table](../README.md#choose-your-version).
- Windows is a separate x64 portable client: [Windows guide](WINDOWS.md).

## Install on Mac

1. Download the Mac DMG for your chosen published release.
2. Open it and copy ReadyCheck.app to Applications.
3. Open ReadyCheck from Applications.

Mac packages use the established self-signed ReadyCheck identity, not Developer ID signing or notarization. If macOS blocks the first launch, its normal approval is under **System Settings → Privacy & Security → Open Anyway**. Updates may also require normal Keychain confirmation.

## Connect a service

| Service | In Settings → Connection | Reading scope |
| --- | --- | --- |
| Codex | Select Codex, choose Sign in to ReadyCheck and complete browser OAuth. | Returned quota windows and matching-account capabilities. |
| Claude Code | Sign in with the local CLI and start a session. | Quota and reset times reported by the session. |
| Muse | Select Muse, open the separate web sign-in window, sign in and choose Read usage and finish. | Muse personal-agent weekly allowance, reset and plan; not Muse Code/API billing. Live sign-in/read/refresh verified on this Mac. Use Reload page if the official login session expires. |
| DeepSeek | Select DeepSeek and enter your API Key directly in the native app. | Official API balance, currency and granted/topped-up components; not website/app chat usage. |
| Tripo Studio | Sign in. If needed, Option-click the remaining count or Alt-click on Windows. | Web creation credits. |

The normal Codex callback uses `localhost:1455`; if automatic completion fails, use the app's final-callback-URL fallback. Treat the complete callback URL as a credential and do not post it publicly.

Use **Retry credential access** when existing Keychain access needs confirmation. Complete the macOS prompt rather than replacing the saved Key. Each service's disconnect control removes its own stored credential; account/connection history remains separate. Never send a password or Key through an issue or chat.

## Upgrade

1. Quit ReadyCheck normally before replacing its application bundle.
2. Copy the new package to the same Applications location and reopen it.
3. Approve normal Keychain prompts if requested, then verify a fresh read for each connected service.

Existing settings, saved Widget positions, histories and account-specific card consent are retained by the current upgrade path. 0.7.0 same-bundle quit/relaunch and exact comparison of 13 display/selection/frame preferences passed. That does not replace OS login/reboot or all migration/device acceptance; see [current checks](versions/0.7.0/QA.md).

## Find the controls

- **Overview:** readings, local history and account benefits; current source opens benefits by default.
- **Settings → Reminders:** independent quota, recovery, expiry and DeepSeek balance rules. Optional automatic card use requires separate account consent.
- **Settings → Display:** capsule/edge strip, information card, notch, always-on-top and visibility controls. Ordinary capsule clicks preview; only the pin button keeps details open.
- **Settings → General:** language, one-minute refresh information, launch at login and update checks.
- **Notification history:** delivery/withdrawal records. Card outcomes remain in Card use and checks.

For a source build use the [README instructions](../README.md#build-and-contribute). Distribution validation follows the [release process](RELEASE.md).
