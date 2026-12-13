# ReadyCheck 0.8.0 live subscription checks

[简体中文](LIVE_VALIDATION.zh-CN.md) · [Verification](QA.md) · [Product plan](PLAN.md)

## Installed 0.8.0 app

Sign in under Settings → Connection → Claude Code and choose a folder to start a session. Compare the capsule using the checks below, then verify that stopping capture or exiting clears it. The script below is for isolated diagnostics.

## Start a check

1. Sign in to a supported Claude subscription in Claude Code and record the result of `claude --version`. Open the Mac preview.
2. Run the following from the repository root. Use `--claude` for a verified local CLI outside PATH.

   ```sh
   python3 -B docs/versions/0.8.0/live_statusline_session.py
   ```

3. Send one short ordinary message in that Claude Code session. After the response, open the JSON path printed in Terminal in the Mac preview and open the desktop capsule. Compare both windows with Claude Code's `/usage`.

The launcher starts a separate session in a private temporary directory and supplies session-specific settings. It forwards the original user-level status-line command's inputs and outputs. Project settings and organization-managed overrides require separate compatibility checks. Only quota windows, sample times, and the end reason go to the local artifacts. Quota fields can appear after Claude Code receives its first API response. [Status-line fields](https://code.claude.com/docs/en/statusline#rate-limit-usage) · [Claude Code hooks](https://code.claude.com/docs/en/hooks#sessionend)

| Check | Pass condition |
| --- | --- |
| Live quota | Record which windows are present. Compare quota using the same rounding and compare reset times in the same time zone and at display precision. The capsule explains each missing window. |
| Existing status line | Where the tester has a status line, compare the original output under equivalent working-directory conditions. Reopen Claude Code normally after the check and confirm the user configuration is unchanged. |
| Exit and logout | Test `/exit` first. In a separate run, verify the actual `SessionEnd` hook on `/logout`. Upon the hook the old sample should disappear on the next preview read. When the launcher exits it also removes the temporary directory. If only exit cleanup was observed, the logout hook remains unverified. |
| Account switch | Clear the first account's sample before logging in with a second supported account and launching a new check. Confirm the first percentage stays absent until the second session writes a reading. Keep the cross-account result pending if only one account is available. |
| Freshness | Inspect a missing window, a new sample, and an idle or expired sample. Use live cadence to calibrate the preview's current five-minute freshness rule. |

Record client and macOS versions, test time, observed hook reason, pass or failure per check, and redacted screenshots if necessary. Record agreement and field presence without copying account identifiers, real quota values, or raw client logs.
