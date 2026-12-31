# 0.8.8 QA

[Plan](PLAN.md) · [Parity](PARITY.md) · [0.8.7](../0.8.7/QA.md)

## 2026-12-30 release verification

At publication main and v0.8.8 pointed to `6e9f51b` and latest returned v0.8.8. All three anonymous downloads matched the originals byte for byte. Both packages passed [SHA-256 verification](https://github.com/whnnick/readycheck/releases/download/v0.8.8/SHA256SUMS). The Windows updater found the release from 0.8.7 and no update from 0.8.8.

- Mac passed 350 core, 227 app and 14 Muse parser tests. Verified suites for [65 retained behaviors](../0.8.7/RETENTION.md) without storage migration. DMG integrity, self-signature and installation passed. The credential helper signature hash and a digest of 15 preferences were unchanged. Installed Codex, Muse and DeepSeek readings and manual refresh passed. No Keychain prompt was observed.
- Windows compatibility checks passed. The first native launch check exited with code 1 after about 21.3 seconds. Two independent runs of the same commit passed all four phases, taking 16.7 and 16.2 seconds for the first phase. The ZIP contained 33 files with 27 matching scripts. The original exit remains unexplained. Passing retries do not establish a fix. See device, account and taskbar limitations below.

[v0.8.8](https://github.com/whnnick/readycheck/releases/tag/v0.8.8) · [Windows regression](https://github.com/whnnick/readycheck/actions/runs/52749598619) · [WebView2 #1](https://github.com/whnnick/readycheck/actions/runs/52749597909/attempts/1) · [#2](https://github.com/whnnick/readycheck/actions/runs/52749597909/attempts/2) · [Independent run](https://github.com/whnnick/readycheck/actions/runs/52750344492)

### 2027-01-01 Windows startup investigation

The [isolated diagnostic run](https://github.com/whnnick/readycheck/actions/runs/53053221602) used v0.8.8 with test instrumentation. All four normal phases passed. The first main window took 5648 ms, widget 107 ms and strip 94 ms. A separate 16-second widget delay produced a host timeout, successful window creation (16084 ms including the delay), backend exit 1 and application exit 1, in that order.

- The [synchronous bridge](../../../apps/windows/host/transport.cjs) waits 15 seconds per reply. An exception during [window creation](../../../apps/windows/host/runtime.cjs) can terminate the worker. The [host](../../../apps/windows/src-tauri/src/main.rs) returns 1 after backend output ends and the child exits, regardless of the underlying failure.
- In a local isolated control, a 14-second delay passed and 16 seconds timed out. Immediate rejection also returned 1. A temporary 30-second wait for creation passed the 16-second case. No release code changed.
- Original stderr was discarded. The 21.3 seconds measured the whole phase and cannot identify an individual timeout. The failure did not recur under normal conditions. Preserve sanitized error categories, request timings and child exit status in future diagnostics.

### 0.8.8-dev.2

[WebView2](https://github.com/whnnick/readycheck/actions/runs/52745191834) · [Windows regression](https://github.com/whnnick/readycheck/actions/runs/52745205997)

Test commit `c9ad1c9` passed all four launch phases. Checked ZIP integrity and SHA-256 for the 36.06 MiB development build with 33 files and 27 matching scripts. Mac passed 350 core and 227 app tests.

RC03 and RC20. During background login startup, `src-tauri/src/smoke.rs` posted two synthetic power notifications to the widget and observed one refresh without opening the main window. Timer tests covered a separate wake and reference shell tests covered future and expired snooze deadlines. On hardware wake before and after snooze expiry, check refresh, keep the main window closed, preserve manual hiding and verify reconnection.

### 0.8.8-dev.1

[WebView2](https://github.com/whnnick/readycheck/actions/runs/52725848765) · [Windows regression](https://github.com/whnnick/readycheck/actions/runs/52725875605)

Verified the 36.06 MiB portable archive from test commit `86845ac`. It contains 33 files with matching service sources and no fixture markers.

## Development checks

Mac passed 350 core and 227 app tests with only a version change in the application source. Windows includes legacy Electron reference tests. Native WebView2 checks use synthetic data.

- RC09, RC11, RC25. Run `npm run check:tauri` to simulate offline startup, a 45-second timeout, retry, zero credits, registry denial and failed cleanup. Recovery opens no login window. Cleanup errors are reported while monitoring stays disabled.
- RC23, RC25. Launch the test build four times. Store separate persistent cookies and localStorage markers at one local origin. Check both after moving to a path containing spaces, then clear Muse and Tripo individually and check subsequent launches. A test registry key covers clean install, relocation, removal and unknown commands. Background launch checks preferences, tray access and DPAPI with synthetic data.
- RC19. Taskbar logic is unchanged. A substitute Win32 window and a reorder event test recovery within 500 ms. Other checks cover missing samples, insufficient space, overlays and main window close.

## Windows 11 device checks

1. Use the same Windows user. Connect Muse and Studio in 0.8.7. Record readings and startup state. Fully exit before manually starting 0.8.8 in another directory. Check readings, history, placement and offline startup followed by online refresh.
2. Sign out and reboot. Confirm only the new copy starts in the background. Repeat with startup disabled. Disconnect one service at a time and check isolation after restart. Expired or session-only cookies can require sign-in.
3. Close the main window and repeatedly click blank taskbar space. Launch the player and ReadyCheck in both orders. Check 100% and 150% scaling, focus, overlap, dual monitors, fullscreen and Explorer restart.

Release gates cover both regression suites, DMG signature and resources, four Windows launches, packaged sources and checksums. Any failure blocks publication. The table separates automated coverage from device checks. Isolated credential upgrade and removal passed. No live redemption was performed.

| ID | Verified behavior | Remaining live scope |
|---|---|---|
| RC01 | OAuth callback, state and error handling | Live browser account switch |
| RC03 | Minute cadence, retries and one refresh for paired simulated wake messages | Extended sleep and reconnection |
| RC08 | Claude Code session state, stop and disconnect | Paid account and switching |
| RC09 | Loading state, offline retry, restored 70% reading and disconnect | Windows reboot with live account and expiry |
| RC10 | DeepSeek balance deltas exclude top-ups and long gaps | Same live account on both systems |
| RC11 | Synthetic Studio pages with zero and ambiguous credits | Live Studio session and spending |
| RC13 | Recovery, retry and withdrawal state | OS notification center withdrawal |
| RC15 | History, alert settings and navigation | Clicking a real system banner |
| RC16 | Default off, simulated consent, idempotency and retry | No real card spent by design |
| RC18 | Capsule and strip details, pin, Escape and hourly usage | Physical multi-display occlusion |
| RC19 | Docking, scaling, drag, space and simulated strip recovery | Windows 11 taskbar clicks, focus and multi-monitor fullscreen transitions |
| RC20 | Persisted snooze, startup, manual restore and simulated expiry on wake | Timer expiry across reboot |
| RC23 | Mac install checks, Windows simulated background launch and tray restore | Actual logout and login |
| RC24 | Stable comparison, skip logic and stable release filtering | On-device Windows upgrade prompt |
| RC25 | Mac interaction tests, Windows DPAPI and browser isolation after relocation | First approval on legacy items, live accounts and OS reboot |
