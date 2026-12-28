# 0.8.3 Black-box checks

[中文](QA.zh-CN.md) · [Plan](PLAN.md) · [Parity](PARITY.md) · [Retention](RETENTION.md) · [Notes](RELEASE_NOTES.md)

24 paired functional reviews. RC02, 04–07, 12, 14, 17, 21 and 22 cover account isolation, benefits, charts, reminders, display and navigation. The 14 rows below passed functional tests with live coverage remaining in the last column. No new provider or known regression. Version consistency, builds and package integrity must pass before publication. Live redemption is outside this test plan.

Mac ran 349 core and 227 app checks serially with READYCHECK_UI_EVIDENCE_DIR. The development app was switched to 7d and restored to Auto. Windows ran check, smoke, smoke:ui, smoke:capsule, smoke:shell and smoke:network with isolated settings and a local proxy. [Windows CI](https://github.com/whnnick/readycheck/actions/runs/52197125401)

| ID | Verified behavior | Remaining live scope |
|---|---|---|
| RC01 | OAuth callback, state and error handling | Live browser account switch |
| RC03 | Minute cadence, retries and injected resume | Extended sleep and reconnection |
| RC08 | Claude Code session state, stop and disconnect | Paid account and switching |
| RC09 | Muse session and reset, live Mac development refresh | Live Windows web session |
| RC10 | DeepSeek balance deltas exclude top-ups and long gaps | Same live account on both systems |
| RC11 | Synthetic Studio pages with zero and ambiguous credits | Live Studio session and spending |
| RC13 | Recovery, retry and withdrawal state | OS notification center withdrawal |
| RC15 | History, alert settings and navigation | Clicking a real system banner |
| RC16 | Default off, simulated consent, idempotency and retry | No real card spent by design |
| RC18 | Capsule and strip details, pin, Escape and hourly usage | Physical multi-display occlusion |
| RC19 | Docking, scaling, drag and space behavior tests | Multi-monitor fullscreen transitions |
| RC20 | Persisted snooze, startup and manual restore | Timer expiry across reboot |
| RC23 | Mac install checks, Windows background launch and login registration round trip | Actual logout and login |
| RC24 | Stable comparison, skip logic and live lookup from 0.8.1 to 0.8.2 | On-device Windows upgrade prompt |
