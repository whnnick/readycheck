# 0.8.3 cross-platform parity

[简体中文](PLAN.zh-CN.md) · [Matrix](../../PARITY.md) · [Results](PARITY.md) · [Black-box checks](QA.md)

Keep Codex, Claude Code, Muse, DeepSeek and Tripo Studio, existing connections and native storage. Retain native differences such as the Mac notch and Windows taskbar.

- RC01–07 Check OAuth, account identity, refresh, benefits and usage. Keep the last success time offline and isolate history by account. Use consistent consumption rules and UTC token comparisons.
- RC08–11 Exercise each connection, refresh, disconnect and reconnect flow. Read only Studio web credits for Tripo.
- RC12–16 Check thresholds, recovery, expiry, notification delivery and redemption records. Keep automatic redemption off by default and test with mock services.
- RC17–20 Check Quick Display, aggregate and single-service widgets, cards, pinning, docking and snooze. Hide disconnected and deselected services.
- RC21–24 Check navigation, languages, shortcuts, login items and updates.

Update the matrix and version-specific evidence for each release. Development accepts OPEN. Release requires a fresh review on both systems.
