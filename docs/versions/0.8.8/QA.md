# 0.8.8 QA

[Plan](PLAN.md) · [Parity](PARITY.md) · [0.8.7](../0.8.7/QA.md)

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
