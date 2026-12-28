# 0.8.3-dev.1 双端核对 / Platform checks

[对照表 / Matrix](../../PARITY.md) · [QA](QA.md) · [验收](QA.zh-CN.md)

PASS 为已核对的测试范围，OPEN 为待验收。涉及系统集成或真实订阅的条目保留 OPEN。

PASS covers the tested scope. OPEN includes outstanding native and live-account checks.

| ID | Mac | Windows | 复查入口 / Checks |
|---|---|---|---|
| RC01 | OPEN | OPEN | Tests/ReadyCheckCoreTests/CodexOAuthQuotaProviderTests.swift,apps/windows/tests/oauth.test.js |
| RC02 | PASS | PASS | Tests/ReadyCheckAppTests/AccountHistoryTests.swift,apps/windows/tests/app-state-auth.test.js |
| RC03 | OPEN | OPEN | Tests/ReadyCheckAppTests/MainWindowTests.swift,apps/windows/tests/app-state-auth.test.js |
| RC04 | PASS | PASS | Tests/ReadyCheckCoreTests/QuotaModelsTests.swift,apps/windows/tests/usage-parser.test.js |
| RC05 | PASS | PASS | Tests/ReadyCheckCoreTests/QuotaUsageAggregationTests.swift,apps/windows/tests/cross-platform.test.js |
| RC06 | PASS | PASS | Tests/ReadyCheckCoreTests/TokenUsageComparisonTests.swift,apps/windows/tests/cross-platform.test.js |
| RC07 | PASS | PASS | Tests/ReadyCheckCoreTests/QuotaPaceTests.swift,apps/windows/tests/cross-platform.test.js |
| RC08 | OPEN | OPEN | Tests/ReadyCheckAppTests/ClaudeCodeConnectionTests.swift,apps/windows/tests/connections.test.js |
| RC09 | OPEN | OPEN | Tests/ReadyCheckAppTests/MuseConnectionTests.swift,apps/windows/tests/connections.test.js |
| RC10 | OPEN | OPEN | Tests/ReadyCheckAppTests/DeepSeekDecreaseChartTests.swift,apps/windows/tests/parity.test.js |
| RC11 | OPEN | OPEN | Tests/ReadyCheckAppTests/TripoStudioTests.swift,apps/windows/tests/capsule-ui.test.cjs |
| RC12 | PASS | PASS | Tests/ReadyCheckCoreTests/LowQuotaReminderTests.swift,apps/windows/tests/cross-platform.test.js |
| RC13 | PASS | OPEN | Tests/ReadyCheckCoreTests/QuotaRecoveryReminderTests.swift,apps/windows/tests/cross-platform.test.js |
| RC14 | PASS | PASS | Tests/ReadyCheckCoreTests/QuotaReminderTests.swift,apps/windows/tests/reminder-store.test.js |
| RC15 | OPEN | OPEN | Tests/ReadyCheckAppTests/QuotaNotificationServiceTests.swift,apps/windows/tests/capsule-ui.test.cjs |
| RC16 | OPEN | OPEN | Tests/ReadyCheckCoreTests/ResetCreditReliabilityTests.swift,apps/windows/tests/parity.test.js |
| RC17 | PASS | PASS | Tests/ReadyCheckAppTests/AggregateCapsuleTests.swift,apps/windows/tests/capsule-ui.test.cjs |
| RC18 | PASS | OPEN | Tests/ReadyCheckAppTests/CapsuleUsageTests.swift,apps/windows/tests/capsule-ui.test.cjs |
| RC19 | OPEN | OPEN | Tests/ReadyCheckAppTests/EdgeRailWidgetTests.swift,apps/windows/tests/capsule.test.js |
| RC20 | PASS | OPEN | Tests/ReadyCheckCoreTests/WidgetSnoozePreferenceTests.swift,apps/windows/tests/cross-platform.test.js |
| RC21 | PASS | PASS | Tests/ReadyCheckAppTests/MainWindowTests.swift,apps/windows/tests/capsule-ui.test.cjs |
| RC22 | PASS | PASS | Tests/ReadyCheckAppTests/NavigationFocusAppearanceTests.swift,apps/windows/tests/capsule-ui.test.cjs |
| RC23 | OPEN | OPEN | Tests/ReadyCheckAppTests/LaunchAtLoginInstallationTests.swift,apps/windows/tests/taskbar.test.js |
| RC24 | PASS | OPEN | Tests/ReadyCheckCoreTests/UpdateCheckerTests.swift,apps/windows/tests/cross-platform.test.js |
