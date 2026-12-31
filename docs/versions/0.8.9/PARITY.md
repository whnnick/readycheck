# 0.8.9 双端核对 / Platform checks

[Matrix / 对照表](../../PARITY.md) · [QA](QA.md) · [验收](QA.zh-CN.md)

PASS 表示双端功能测试通过，LIMITED 标记仍需实机验证的范围。

PASS covers paired functional checks. LIMITED marks live checks listed in QA.

| ID | Mac | Windows | 复查入口 / Checks | 覆盖 / Scope |
|---|---|---|---|---|
| RC01 | PASS | PASS | Tests/ReadyCheckCoreTests/CodexOAuthTests.swift,apps/windows/tests/oauth.test.js | LIMITED |
| RC02 | PASS | PASS | Tests/ReadyCheckAppTests/AccountHistoryTests.swift,apps/windows/tests/app-state-auth.test.js | AUTOMATED |
| RC03 | PASS | PASS | Tests/ReadyCheckAppTests/MainWindowTests.swift,apps/windows/tests/native-shell.test.cjs,apps/windows/tests/web-recovery.test.cjs | LIMITED |
| RC04 | PASS | PASS | Tests/ReadyCheckCoreTests/QuotaModelsTests.swift,apps/windows/tests/usage-parser.test.js | AUTOMATED |
| RC05 | PASS | PASS | Tests/ReadyCheckCoreTests/QuotaUsageAggregationTests.swift,apps/windows/tests/cross-platform.test.js | AUTOMATED |
| RC06 | PASS | PASS | Tests/ReadyCheckCoreTests/TokenUsageComparisonTests.swift,apps/windows/tests/cross-platform.test.js | AUTOMATED |
| RC07 | PASS | PASS | Tests/ReadyCheckCoreTests/QuotaPaceTests.swift,apps/windows/tests/cross-platform.test.js | AUTOMATED |
| RC08 | PASS | PASS | Tests/ReadyCheckAppTests/ClaudeCodeConnectionTests.swift,apps/windows/tests/connections.test.js | LIMITED |
| RC09 | PASS | PASS | Tests/ReadyCheckAppTests/MuseConnectionTests.swift,apps/windows/tests/web-recovery.test.cjs | LIMITED |
| RC10 | PASS | PASS | Tests/ReadyCheckAppTests/DeepSeekDecreaseChartTests.swift,apps/windows/tests/parity.test.js | LIMITED |
| RC11 | PASS | PASS | Tests/ReadyCheckAppTests/TripoStudioTests.swift,apps/windows/tests/web-recovery.test.cjs | LIMITED |
| RC12 | PASS | PASS | Tests/ReadyCheckCoreTests/LowQuotaReminderTests.swift,apps/windows/tests/cross-platform.test.js | AUTOMATED |
| RC13 | PASS | PASS | Tests/ReadyCheckCoreTests/QuotaRecoveryReminderTests.swift,apps/windows/tests/cross-platform.test.js | LIMITED |
| RC14 | PASS | PASS | Tests/ReadyCheckCoreTests/QuotaReminderTests.swift,apps/windows/tests/reminder-store.test.js | AUTOMATED |
| RC15 | PASS | PASS | Tests/ReadyCheckAppTests/QuotaNotificationServiceTests.swift,apps/windows/tests/capsule-ui.test.cjs | LIMITED |
| RC16 | PASS | PASS | Tests/ReadyCheckCoreTests/ResetCreditReliabilityTests.swift,apps/windows/tests/parity.test.js | LIMITED |
| RC17 | PASS | PASS | Tests/ReadyCheckAppTests/AggregateCapsuleTests.swift,apps/windows/tests/capsule-ui.test.cjs | AUTOMATED |
| RC18 | PASS | PASS | Tests/ReadyCheckAppTests/CapsuleUsageTests.swift,apps/windows/tests/capsule-ui.test.cjs | LIMITED |
| RC19 | PASS | PASS | Tests/ReadyCheckAppTests/EdgeRailWidgetTests.swift,apps/windows/tests/taskbar.test.js | LIMITED |
| RC20 | PASS | PASS | Tests/ReadyCheckCoreTests/WidgetSnoozePreferenceTests.swift,apps/windows/tests/native-shell.test.cjs,apps/windows/tests/startup.test.cjs | LIMITED |
| RC21 | PASS | PASS | Tests/ReadyCheckAppTests/MainWindowTests.swift,apps/windows/tests/capsule-ui.test.cjs | AUTOMATED |
| RC22 | PASS | PASS | Tests/ReadyCheckAppTests/NavigationFocusAppearanceTests.swift,apps/windows/tests/capsule-ui.test.cjs | AUTOMATED |
| RC23 | PASS | PASS | Tests/ReadyCheckAppTests/LaunchAtLoginInstallationTests.swift,apps/windows/tests/native-shell.test.cjs | LIMITED |
| RC24 | PASS | PASS | Tests/ReadyCheckCoreTests/UpdateCheckerTests.swift,apps/windows/tests/cross-platform.test.js | LIMITED |
| RC25 | PASS | PASS | Tests/ReadyCheckCoreTests/KeychainReadInteractionTests.swift,apps/windows/tests/tauri.test.cjs | LIMITED |

WebView2 · [Native tests / 原生测试](../../../apps/windows/src-tauri/src/smoke.rs) · [Overlay / 小窗避让](../../../apps/windows/tests/taskbar-overlay.test.cjs) · [Migration / 迁移](../../../apps/windows/tests/tauri.test.cjs)
