# 0.8.9 QA

[Plan](PLAN.md) · [QA](QA.md) · [Parity](PARITY.md) · [Retention](RETENTION.md) · [Notes](RELEASE_NOTES.md)

The [0.8.8 investigation](../0.8.8/QA.md) reproduced a timeout exit. The original cause remains unknown. Tests cover rejection, delays, early readiness, log rotation and redaction. Release requires both regression suites, six Windows phases, DMG signature and package checks. Live limits follow.

RC18, RC19 and RC23. In addition to launch, relocation, login and cleanup, inject widget delays of 16 and 32 seconds and reject the first strip creation. Check tray and main window requests while waiting, strip recovery and reuse of a late window after timeout. Component retries back off independently from 1 to 2 to 4 seconds up to 30 seconds, stopping on quit.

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
