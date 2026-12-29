# 0.8.6 Black-box checks

[中文](QA.zh-CN.md) · [Plan](PLAN.md) · [Parity](PARITY.md) · [Retention](RETENTION.md) · [Notes](RELEASE_NOTES.md)

25 paired functional reviews. RC02, 04–07, 12, 14, 17, 21 and 22 cover account isolation, benefits, charts, reminders, display and navigation. The 15 rows below passed functional tests with live coverage remaining in the last column. No new provider or known regression. Version consistency, builds and package integrity must pass before publication. Live redemption is outside this test plan.

Run Swift serially and scripts/test_credential_upgrade.sh using two separately signed builds and synthetic items in a random namespace. Exercise add, update, read, delete and unknown key rejection. Windows runs check, smoke, smoke:ui, smoke:capsule, smoke:shell, smoke:network and smoke:restart. The last starts three processes with a local page fixture and persistent browser storage.

Windows strip checks for RC17–20 and RC23. Simulate process exit, 15 seconds without initial output and a 6-second stall, then check hiding and retry after 5 seconds. Test insufficient space, disconnected or deselected services, snooze, disable and recovery. Isolated Electron checks exercise hints, strip and upward expansion.

Windows 11 device verification remains open. Enable Settings → Taskbar strip, connect and select one service and keep the primary bottom taskbar visible. Check startup, Explorer restart, scaling, multiple displays and occlusion. Record the status in Settings.

RC19 simulates occlusion at unchanged bounds, normal stacking and no space. Windows native tests use two topmost windows to check detection, raising and focus, and separately check the recovery call on main window close. Live Explorer behavior on Windows 11 still needs the following device check.

Close the main window and separately click empty taskbar space. With a selected connected service, the strip enabled and a free primary bottom slot, check visibility after the next probe and unchanged foreground focus. Check fullscreen hiding, snooze and no free slot.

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
| RC23 | Mac install checks, Windows background launch and login registration round trip | Actual logout and login |
| RC24 | Stable comparison, skip logic and stable release filtering | On-device Windows upgrade prompt |
| RC25 | Distinct host builds, same helper identity and silent synthetic reads. Windows checks two encrypted items across launches. | First approval on legacy items, live accounts and OS reboot |
