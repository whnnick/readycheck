# ReadyCheck 0.8.0

[简体中文](RELEASE_NOTES.zh-CN.md)

The Mac capsule shows Claude Code when you sign in and select it in Quick Display. Click the row for 5-hour and 7-day remaining quota, reset times and the last reading.

## Using the integration

Under **Settings → Connection → Claude Code**, sign in with the official CLI, choose a working folder and start a session. After the first response, ReadyCheck checks that session’s status line every minute for subscription usage. Stopping the reader or ending the session clears readings. Signing out hides the row.

- Requires an installed Claude Code CLI and eligible Claude subscription. Sign-in opens Terminal and a browser. Requests in the session count against your plan.
- The session uses temporary settings and forwards input to the existing user-level status line command. The local usage file contains quota and times only. Percentages disappear after five minutes or when a reset is due.
- Hide Claude Code independently in Quick Display. Codex, Muse and DeepSeek follow their existing connections and selections.

## Downloads

The macOS 14+ DMG uses a self-signed ReadyCheck certificate and has no Apple notarization. The portable Windows x64 ZIP continues to provide the Codex client.
