# 0.8.3-dev.1 black-box checks

[简体中文](QA.zh-CN.md) · [Plan](PLAN.md) · [Results](PARITY.md)

| Scope | Procedure and expectation | Evidence |
|---|---|---|
| RC01–07 | Reject other workspaces and retain last success offline. Switch between tokens and local usage. Exclude resets, missing readings and long gaps. | Mock requests and chart interactions passed. Native callback, resume and live account changes pending. |
| RC08–11 | Connect, refresh and disconnect. Check hidden rows, stopping Claude readings, Muse resets, DeepSeek balance and zero Studio credits. | Fixtures and web extraction passed. Muse updated in the Mac development build. Codex and DeepSeek required Keychain confirmation. Live Claude and Studio pending. |
| RC12–16 | Establish baselines, notify once per low cycle, check independent recovery, disable expiry and simulate redemption timeouts. | Logic tests passed. No real credit spent. Native delivery, withdrawal and live consent pending. |
| RC17–20 | Check Auto, 5h and 7d rings and hourly consumption. Hover or click to preview, pin explicitly and press Escape. Switch single-service widget, cards and snooze. | Mac switched to 7d and back. Windows packaged UI tested with Electron on macOS. Native DPI, docking, fullscreen and restart pending. |
| RC21–24 | Switch all four pages in both languages. Sign out and back in with login startup. Check and skip an update. | Page and version tests passed. Windows tray, icon cache, online update and both login items pending. |

## Evidence and blockers

- Serial Swift run with a temporary READYCHECK_UI_EVIDENCE_DIR passed all 349 core and 227 app tests. Two earlier parallel window and preference failures did not reproduce serially.
- Windows npm run check, smoke, smoke:ui and smoke:capsule passed. Verified ZIP integrity, nine EXE icon sizes and packaged sources. The EXE has not been run on Windows.
- 14 of 24 rows have at least one OPEN result. Block publication pending native and live evidence. Do not spend a real credit for validation.
