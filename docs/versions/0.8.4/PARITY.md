# 0.8.4 双端核对 / Platform checks

[对照表 / Matrix](../../PARITY.md) · [QA](QA.md) · [验收](QA.zh-CN.md)

PASS 仅表示对应双端功能测试通过。LIMITED 行仍有账户、系统环境或人工操作限制，逐项见验收记录。

PASS covers the paired functional tests. LIMITED flags remaining live checks listed in QA.

| ID | Mac | Windows | 复查入口 / Checks | 覆盖 / Scope |
|---|---|---|---|---|
| RC01 | PASS | PASS | Tests/ReadyCheckCoreTests/CodexOAuthTests.swift,apps/windows/tests/oauth.test.js | LIMITED |
| RC02 | PASS | PASS | Tests/ReadyCheckAppTests/AccountHistoryTests.swift,apps/windows/tests/app-state-auth.test.js | AUTOMATED |
| RC03 | PASS | PASS | Tests/ReadyCheckAppTests/MainWindowTests.swift,apps/windows/tests/native-shell.test.cjs | LIMITED |
| RC04 | PASS | PASS | Tests/ReadyCheckCoreTests/QuotaModelsTests.swift,apps/windows/tests/usage-parser.test.js | AUTOMATED |
| RC05 | PASS | PASS | Tests/ReadyCheckCoreTests/QuotaUsageAggregationTests.swift,apps/windows/tests/cross-platform.test.js | AUTOMATED |
| RC06 | PASS | PASS | Tests/ReadyCheckCoreTests/TokenUsageComparisonTests.swift,apps/windows/tests/cross-platform.test.js | AUTOMATED |
| RC07 | PASS | PASS | Tests/ReadyCheckCoreTests/QuotaPaceTests.swift,apps/windows/tests/cross-platform.test.js | AUTOMATED |
| RC08 | PASS | PASS | Tests/ReadyCheckAppTests/ClaudeCodeConnectionTests.swift,apps/windows/tests/connections.test.js | LIMITED |
| RC09 | PASS | PASS | Tests/ReadyCheckAppTests/MuseConnectionTests.swift,apps/windows/tests/restart.test.cjs | LIMITED |
| RC10 | PASS | PASS | Tests/ReadyCheckAppTests/DeepSeekDecreaseChartTests.swift,apps/windows/tests/parity.test.js | LIMITED |
| RC11 | PASS | PASS | Tests/ReadyCheckAppTests/TripoStudioTests.swift,apps/windows/tests/capsule-ui.test.cjs | LIMITED |
| RC12 | PASS | PASS | Tests/ReadyCheckCoreTests/LowQuotaReminderTests.swift,apps/windows/tests/cross-platform.test.js | AUTOMATED |
| RC13 | PASS | PASS | Tests/ReadyCheckCoreTests/QuotaRecoveryReminderTests.swift,apps/windows/tests/cross-platform.test.js | LIMITED |
| RC14 | PASS | PASS | Tests/ReadyCheckCoreTests/QuotaReminderTests.swift,apps/windows/tests/reminder-store.test.js | AUTOMATED |
| RC15 | PASS | PASS | Tests/ReadyCheckAppTests/QuotaNotificationServiceTests.swift,apps/windows/tests/capsule-ui.test.cjs | LIMITED |
| RC16 | PASS | PASS | Tests/ReadyCheckCoreTests/ResetCreditReliabilityTests.swift,apps/windows/tests/parity.test.js | LIMITED |
| RC17 | PASS | PASS | Tests/ReadyCheckAppTests/AggregateCapsuleTests.swift,apps/windows/tests/capsule-ui.test.cjs | AUTOMATED |
| RC18 | PASS | PASS | Tests/ReadyCheckAppTests/CapsuleUsageTests.swift,apps/windows/tests/capsule-ui.test.cjs | LIMITED |
| RC19 | PASS | PASS | Tests/ReadyCheckAppTests/EdgeRailWidgetTests.swift,apps/windows/tests/capsule.test.js | LIMITED |
| RC20 | PASS | PASS | Tests/ReadyCheckCoreTests/WidgetSnoozePreferenceTests.swift,apps/windows/tests/native-shell.test.cjs | LIMITED |
| RC21 | PASS | PASS | Tests/ReadyCheckAppTests/MainWindowTests.swift,apps/windows/tests/capsule-ui.test.cjs | AUTOMATED |
| RC22 | PASS | PASS | Tests/ReadyCheckAppTests/NavigationFocusAppearanceTests.swift,apps/windows/tests/capsule-ui.test.cjs | AUTOMATED |
| RC23 | PASS | PASS | Tests/ReadyCheckAppTests/LaunchAtLoginInstallationTests.swift,apps/windows/tests/native-shell.test.cjs | LIMITED |
| RC24 | PASS | PASS | Tests/ReadyCheckCoreTests/UpdateCheckerTests.swift,apps/windows/tests/cross-platform.test.js | LIMITED |
| RC25 | PASS | PASS | Tests/ReadyCheckCoreTests/KeychainReadInteractionTests.swift,apps/windows/tests/restart.test.cjs | LIMITED |
