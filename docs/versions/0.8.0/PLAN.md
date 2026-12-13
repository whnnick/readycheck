# ReadyCheck 0.8.0 Claude Code quota plan

[简体中文](PLAN.zh-CN.md) · [Verification](QA.md) · [Version index](../../VERSIONS.md)

Help Mac users who work in both Codex and Claude Code see each service's 5-hour and 7-day quota remaining, reset time, and last sample in the aggregate capsule.

- Read the documented Claude Code subscription quota fields from the status line. Users opt into sampling and their existing status line continues to receive its complete input. ReadyCheck needs only the two quota windows and the sampling time.
- Each window can be absent independently. Distinguish never sampled, stale, and waiting for a fresh reading after a window reset. A fresh sample confirms the quota after reset.
- Keep the existing Codex, Muse, and DeepSeek entry points. Verify Claude Code in connection settings, the aggregate capsule, and its detail view first.
- Verify first connection, live reads, session exit, opt-out, and account switching in the installed app. Clear readings on account switch. If ownership cannot be established, hide the affected readings until the user rebinds or a trusted new sample arrives.

The status line can expose quota after the first API response. Its documented fields provide no account identifier for binding. Choose an account-binding approach after testing a live session and an account switch. See QA for the synthetic probe findings and remaining checks. [Anthropic status-line documentation](https://code.claude.com/docs/en/statusline#rate-limit-usage)
