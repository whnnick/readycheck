# ReadyCheck 0.8.0 verification

[简体中文](QA.zh-CN.md) · [Product plan](PLAN.md)

## 0.8.0 distribution

- The [release](RELEASE_NOTES.md) uses per-session monitoring. Settings → Connection → Claude Code includes login, folder selection, session launch and stop controls. Sample import is unnecessary.
- [Retention](../0.3.0/FEATURE_RETENTION.md) uses the existing 0.7.5 account, history and placement stores. Quota, capsule, settings, credential and native window tests cover affected paths for A01–04, E01–03, F02, G01–06, H04 and I01–04. The Claude Code display preference is separate. Windows retains its Codex client.
- Substitute CLI tests cover sign-in, account changes, sign-out and clearing readings. Identity is compared in memory. Only quota and time are written to the usage file. Missing or stale data stays blank. Live quota comparison and cross-account acceptance require eligible accounts. The following entries describe earlier development stages.
- The development run executed 572 Swift tests with three opt-in skips and zero failures. Ten status line script tests and 14 Muse reader tests passed. Synthetic input verified both windows, forwarding and stopping in the mounted DMG. The Windows ZIP passed integrity, service and UI checks.

## Development history

| Requirement | Status | Evidence or remaining work |
| --- | --- | --- |
| Read the 5-hour and 7-day quota and reset times | Partial | Six synthetic tests passed. They cover percentage endpoints and fractions, independent windows, expired or invalid fields, and storage of quota and time only. |
| Preserve an existing status line | Partial | A substitute status line received the original input bytes and kept its stdout, stderr, and exit status. It still ran after a simulated sample-write failure. Verify composition and opt-out in Claude Code itself. |
| Read a live subscription | Pending | Verified the checksum and Apple signature of a temporary Claude Code 2.1.332 binary on macOS. The official read-only login check reported that the client was signed out. Compare a real session sample with Claude Code's own usage display. |
| Handle exit, account switch, and sample ownership | Pending | Synthetic input shows that an expired window produces no recovery reading. Session exit and account changes still need live evidence. |
| Aggregate capsule sample | Verified | Native SwiftUI tests used the 0.7.5 capsule dimensions, glass surfaces, and selection treatment. They produced Chinese and English evidence in dark and light appearances for two windows, weekly only, reset due, and stale data. Both Codex and Claude Code were rendered as the selected service. |
| Mac settings, capsule and upgrade | Implemented | Connection includes Claude Code. Quick Display controls visibility. Native tests cover row changes, selection, pinning and dragging. |

## Reproduce the fixture tests

From the repository root, run the following with Python 3.9 or later.

```sh
python3 -B -m unittest discover -s docs/versions/0.8.0 -v
```

The probe receives status-line JSON on stdin and writes the quota windows and sampling time to the path passed with `--sample`. Pass the existing status-line command and arguments after `--` to forward the original input. Account, session, and path fields in the fixtures are invented. For live tests, use session-specific settings and a private temporary directory. Record field presence, agreement with the usage display, and the account-switch outcome.

## Reproduce the native sample

```sh
READYCHECK_UI_EVIDENCE_DIR=/tmp/readycheck-capsule-evidence swift test --filter ClaudeCodeCapsulePreviewTests
```

Four tests verify the sample JSON states, native layout, file replacement and invalidation, and the reader’s file boundaries. All 15 existing capsule tests and six probe tests also passed. The preview uses a five-minute freshness threshold. Confirm the production threshold against live session cadence. The captures verify the rendered selection states.

## Standalone interactive Mac preview

Run `scripts/build_claude_preview.sh` from the repository root to build, sign, and open a separate app. The 0.8.0 development preview uses sample data and opens its preview window under a distinct bundle ID. The installed app remains on 0.7.5.

- Clicked through both windows, 7 days only, and expired. The weekly-only sample switches the compact readout to the 7-day window. The expired state hides the percentage and explains each window's status.
- Switched between the services. Codex stayed at 82% and 64% while the Claude Code sample was expired.
- Switching languages updated the controls, quota labels, and date formats. Full keyboard and VoiceOver checks are still pending.

## Local file flow from probe to capsule

Generate a sample with this command, then choose the generated JSON with Open sample file in the 0.8.0-dev.2 preview window.

```sh
python3 -c 'import json,time; now=int(time.time()); print(json.dumps({"rate_limits":{"five_hour":{"used_percentage":44,"resets_at":now+18000},"seven_day":{"used_percentage":38,"resets_at":now+604800}}}))' \
  | python3 docs/versions/0.8.0/statusline_probe.py --sample /tmp/readycheck-claude-sample.json
```

- The Python probe wrote the status-line sample and the Mac preview showed 56% and 62%. An atomic replacement containing only the weekly quota removed the five-hour reading and changed the compact display to seven days.
- When the short test window reached its reset time, it waited for a new reading and kept the weekly reading. Moving the file away cleared both readings and showed an unavailable state. Restoring it resumed reading automatically.
- The preview checks the file once per second. Imported samples have unverified account ownership. A production connection still needs a live subscription and an account-switch test.

## Development integration with the desktop capsule

Select Open desktop capsule in the standalone 0.8.0-dev.3 preview. It opens the existing ReadyCheck floating window controller with sample Codex and Claude Code rows. The preview accepts built-in fixtures and local files from the probe. The details identify sample data and the preview uses its own settings and temporary stores.

- Open and close were checked on a Mac. The full Swift regression selected 567 cases with zero failures and three skips. All 20 focused tests passed again after tuning the fixture reset time. A new AppKit event test opens the Claude Code detail with all four service rows present, pins it, clears the Claude Code reading, and switches to Codex while retaining the same panel.
- A Release build and symbol check verified that the compiled binary excludes the Claude Code preview entry. Production account setup, main-window settings, live readings, and account switching remain pending.

The [live subscription checks](LIVE_VALIDATION.md) include a single-session launcher. Four tests cover session-local settings, input and output forwarding, logout markers, and rejection of writes after the session ends. Six probe tests also passed. Live session evidence is pending.

## Full ReadyCheck Mac development build

Run `scripts/build_and_run.sh --full-development` to open the standard ReadyCheck window and menu bar. The script uses a separate app bundle, verifies its signing requirement against the installed build, and normally quits any ReadyCheck instance before launching the candidate. The installed 0.7.5 bundle remains available.

- The aggregate capsule adds a Claude Code row. Standard Codex, Muse, and DeepSeek entries and actions continue to use the existing model and preferences.
- Claude Code starts disconnected. Its details can open a local sample, label account ownership as unverified, and clear the in-memory reading. The selected sample file is scoped to the current run.
- The targeted tests cover the existing provider rows, missing Claude Code data, successful file loads, and explicit removal. The signed full development app was built and launched. Initial non-interactive access to the existing Codex and DeepSeek Keychain items failed. The app’s existing retry controls restored both services. The Mac then showed its standard main window and all four capsule rows. Live Claude Code subscription and account identity still require verification.

## Claude Code sign-in and capsule visibility

The complete 0.8.0-dev.6 app exposes Claude Code under Settings → Connection. Sign in starts the official Claude Code subscription login in Terminal. ReadyCheck reads only the CLI login status, and the capsule detail links back to that settings page.

- The installed development build was checked with a signed-out Claude Code CLI. The Settings entry remains available and the original capsule contains only Codex, Muse, and DeepSeek.
- Regression uses a substitute CLI to verify sign-in and sign-out transitions, preservation of the original service rows, clearing the local sample, and the exact login command arguments. It does not establish live Claude Code quota or account ownership.
- The user can choose an existing CLI or open the installation guide if no executable is found. A supported signed-in subscription is still required for real account acceptance.
