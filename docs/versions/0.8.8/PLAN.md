# 0.8.8-dev.2 · Windows stability

[QA](QA.md) · [Parity](PARITY.md)

Handle failed WebView2 loads without assuming sign-out, wait for profile cleanup on disconnect and repair an existing ReadyCheck startup path on manual launch after relocation.

Windows listens for resume messages in the background, groups notifications until one second of quiet, refreshes usage and reconciles snooze deadlines.

Reuse the separate 0.8.7 WebView2 profiles. Verify Muse and Tripo on restart, relocation, sign-in launch and independent disconnect. Preserve absent and unrelated startup entries. Recheck RC19 without changing taskbar layout or adding providers. Mac changes only its development version.

## Upgrade and recovery

- Exit the old process from the tray, keep the complete service directory and start ReadyCheck.exe manually in the new folder once. Repair only a pre-existing quoted ReadyCheck.exe command for the current user with the single argument `--readycheck-login`. Background launches do not move the registration. Absent or unrelated values are preserved.
- Upgrades from 0.8.7 under the same Windows user reuse separate WebView2 stores. Normal exit keeps the profiles. No cookie export, session extension or Electron sign-in import. After a 45-second page load timeout, retry on the next manual or scheduled refresh.
- Disconnect clears only the selected profile. If clearing fails, report the error and keep monitoring disabled. Check the website account before reconnecting.
