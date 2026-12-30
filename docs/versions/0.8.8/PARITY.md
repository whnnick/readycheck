# 0.8.8-dev.1 双端核对 / Platform checks

[Matrix / 对照表](../../PARITY.md) · [QA](QA.md) · [验收](QA.zh-CN.md)

PASS 表示双端功能测试通过，LIMITED 标记仍需实机验证的范围。

PASS covers paired functional checks. LIMITED marks live checks listed in QA.

| ID | Mac | Windows | 复查入口 / Checks | 覆盖 / Scope |
|---|---|---|---|---|
| RC01 | OPEN | OPEN | Tests/ReadyCheckCoreTests/CodexOAuthTests.swift,apps/windows/tests/oauth.test.js | PENDING |
| RC02 | OPEN | OPEN | Tests/ReadyCheckAppTests/AccountHistoryTests.swift,apps/windows/tests/app-state-auth.test.js | PENDING |
| RC03 | OPEN | OPEN | Tests/ReadyCheckAppTests/MainWindowTests.swift,apps/windows/tests/native-shell.test.cjs | PENDING |
| RC04 | OPEN | OPEN | Tests/ReadyCheckCoreTests/QuotaModelsTests.swift,apps/windows/tests/usage-parser.test.js | PENDING |
| RC05 | OPEN | OPEN | Tests/ReadyCheckCoreTests/QuotaUsageAggregationTests.swift,apps/windows/tests/cross-platform.test.js | PENDING |
| RC06 | OPEN | OPEN | Tests/ReadyCheckCoreTests/TokenUsageComparisonTests.swift,apps/windows/tests/cross-platform.test.js | PENDING |
| RC07 | OPEN | OPEN | Tests/ReadyCheckCoreTests/QuotaPaceTests.swift,apps/windows/tests/cross-platform.test.js | PENDING |
| RC08 | OPEN | OPEN | Tests/ReadyCheckAppTests/ClaudeCodeConnectionTests.swift,apps/windows/tests/connections.test.js | PENDING |
| RC09 | OPEN | OPEN | Tests/ReadyCheckAppTests/MuseConnectionTests.swift,apps/windows/tests/restart.test.cjs | PENDING |
| RC10 | OPEN | OPEN | Tests/ReadyCheckAppTests/DeepSeekDecreaseChartTests.swift,apps/windows/tests/parity.test.js | PENDING |
| RC11 | OPEN | OPEN | Tests/ReadyCheckAppTests/TripoStudioTests.swift,apps/windows/tests/capsule-ui.test.cjs | PENDING |
| RC12 | OPEN | OPEN | Tests/ReadyCheckCoreTests/LowQuotaReminderTests.swift,apps/windows/tests/cross-platform.test.js | PENDING |
| RC13 | OPEN | OPEN | Tests/ReadyCheckCoreTests/QuotaRecoveryReminderTests.swift,apps/windows/tests/cross-platform.test.js | PENDING |
| RC14 | OPEN | OPEN | Tests/ReadyCheckCoreTests/QuotaReminderTests.swift,apps/windows/tests/reminder-store.test.js | PENDING |
| RC15 | OPEN | OPEN | Tests/ReadyCheckAppTests/QuotaNotificationServiceTests.swift,apps/windows/tests/capsule-ui.test.cjs | PENDING |
| RC16 | OPEN | OPEN | Tests/ReadyCheckCoreTests/ResetCreditReliabilityTests.swift,apps/windows/tests/parity.test.js | PENDING |
| RC17 | OPEN | OPEN | Tests/ReadyCheckAppTests/AggregateCapsuleTests.swift,apps/windows/tests/capsule-ui.test.cjs | PENDING |
| RC18 | OPEN | OPEN | Tests/ReadyCheckAppTests/CapsuleUsageTests.swift,apps/windows/tests/capsule-ui.test.cjs | PENDING |
| RC19 | OPEN | OPEN | Tests/ReadyCheckAppTests/EdgeRailWidgetTests.swift,apps/windows/tests/taskbar.test.js | PENDING |
| RC20 | OPEN | OPEN | Tests/ReadyCheckCoreTests/WidgetSnoozePreferenceTests.swift,apps/windows/tests/native-shell.test.cjs | PENDING |
| RC21 | OPEN | OPEN | Tests/ReadyCheckAppTests/MainWindowTests.swift,apps/windows/tests/capsule-ui.test.cjs | PENDING |
| RC22 | OPEN | OPEN | Tests/ReadyCheckAppTests/NavigationFocusAppearanceTests.swift,apps/windows/tests/capsule-ui.test.cjs | PENDING |
| RC23 | OPEN | OPEN | Tests/ReadyCheckAppTests/LaunchAtLoginInstallationTests.swift,apps/windows/tests/native-shell.test.cjs | PENDING |
| RC24 | OPEN | OPEN | Tests/ReadyCheckCoreTests/UpdateCheckerTests.swift,apps/windows/tests/cross-platform.test.js | PENDING |
| RC25 | OPEN | OPEN | Tests/ReadyCheckCoreTests/KeychainReadInteractionTests.swift,apps/windows/tests/restart.test.cjs | PENDING |

WebView2 · [Native tests / 原生测试](../../../apps/windows/src-tauri/src/smoke.rs) · [Overlay / 小窗避让](../../../apps/windows/tests/taskbar-overlay.test.cjs) · [Migration / 迁移](../../../apps/windows/tests/tauri.test.cjs)
