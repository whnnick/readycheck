# 0.8.7 QA

[Plan](PLAN.md) · [Parity](PARITY.md) · [Retention](RETENTION.md) · [Notes](RELEASE_NOTES.md)

PASS across 25 rows denotes functional fixture coverage. Shared interface and service tests include the Electron reference environment. Native WebView2 checks cover five entries, mode switching, capsule, strip, stacking recovery, tray restore, simulated sign-in launch and cross-process decryption. A borderless form represents a media player. Legacy credentials are excluded from import. Both builds and package checks must pass before release.

Pending Windows 11 checks. Close the main window and click blank taskbar space repeatedly to check flicker and focus. Start the music player and ReadyCheck in both orders at 100% and 150% scaling. Check cover, title and controls and hiding without space.

[Windows CI](https://github.com/whnnick/readycheck/actions/runs/52659241800) · [Regression](https://github.com/whnnick/readycheck/actions/runs/52660244104)

| ID | Verified behavior | Remaining live scope |
|---|---|---|
| RC01 | OAuth callback, state and error handling | Live browser account switch |
| RC03 | Minute cadence, retries and injected resume | Extended sleep and reconnection |
| RC08 | Claude Code session state, stop and disconnect | Paid account and switching |
| RC09 | Loading state, offline retry, restored 70% reading and disconnect | Windows reboot with live account and expiry |
| RC10 | DeepSeek balance deltas exclude top-ups and long gaps | Same live account on both systems |
| RC11 | Synthetic Studio pages with zero and ambiguous credits | Live Studio session and spending |
| RC13 | Recovery, retry and withdrawal state | OS notification center withdrawal |
| RC15 | History, alert settings and navigation | Clicking a real system banner |
| RC16 | Default off, simulated consent, idempotency and retry | No real card spent by design |
| RC18 | Capsule and strip details, pin, Escape and hourly usage | Physical multi-display occlusion |
| RC19 | Docking, scaling, drag, space and simulated strip recovery | Windows 11 taskbar clicks, focus and multi-monitor fullscreen transitions |
| RC20 | Persisted snooze, startup and manual restore | Timer expiry across reboot |
| RC23 | Mac install checks, Windows simulated background launch and tray restore | Actual logout and login |
| RC24 | Stable comparison, skip logic and stable release filtering | On-device Windows upgrade prompt |
| RC25 | Distinct host builds, same helper identity and silent synthetic reads. Windows decrypts a synthetic DPAPI value across launches. | First approval on legacy items, live accounts and OS reboot |
