# 双端功能对照表 / Cross-platform parity

新增共享功能时同步添加一行。每次发版复制上版核对记录到新版本目录，更新完整版本号，全部重置为 OPEN，分别检查两端后才能标 PASS。测试文件是复查入口，实测结果写入对应版本 QA。

Add a row for each shared feature. For each release, create a new versioned PARITY.md with the full version, reset all results to OPEN and check each platform before marking PASS. Record actual results in versioned QA.

功能测试通过但实机覆盖有限时，在第五列标 LIMITED，并在两种语言的 QA 表中按编号列出已验证行为和未覆盖范围。失败或未检查的行为保留 OPEN。

Use LIMITED in column five for passing functional checks with live limitations. Record the tested behavior and outstanding scope by ID in both QA tables. Keep failed or unchecked behavior OPEN.

系统差异仅限 macOS 刘海、菜单栏、钥匙串、空间管理和 Windows 任务栏、托盘、系统加密等原生实现。可见性、连接、刷新、读数和提醒规则仍需对齐。

Native notch, menu bar, Spaces, taskbar, tray and credential stores may differ. Visibility, connection, refresh, readings and alert behavior remain shared.

| ID | 功能 / Behavior | macOS | Windows |
|---|---|---|---|
| RC01 | Codex 授权、回调、取消 / OAuth callback and cancellation | Sources/ReadyCheckCore/Auth/CodexOAuth.swift | apps/windows/src/services/oauth.js |
| RC02 | 账号隔离与补充窗口 / Account isolation and extra windows | Sources/ReadyCheckCore/Providers/CodexOAuthQuotaProvider.swift | apps/windows/src/services/app-state.js |
| RC03 | 一分钟刷新、唤醒、失败重试 / Minute refresh, resume and retry | Sources/ReadyCheckApp/App/ReadyCheckApp.swift | apps/windows/src/main.js |
| RC04 | 套餐、有效期、Credits 和重置卡 / Plan and benefits | Sources/ReadyCheckApp/Views/Components/QuotaCardView.swift | apps/windows/src/renderer.js |
| RC05 | 本地消耗、缺失和周期 / Local consumption and gaps | Sources/ReadyCheckCore/Usage/QuotaUsageAggregation.swift | apps/windows/src/capsule-model.js |
| RC06 | Token 日周对比 / UTC token comparisons | Sources/ReadyCheckCore/Usage/TokenUsageComparison.swift | apps/windows/src/capsule-model.js |
| RC07 | 额度趋势及数据不足 / Pace and insufficient readings | Sources/ReadyCheckCore/Usage/QuotaPace.swift | apps/windows/src/capsule-model.js |
| RC08 | Claude Code 登录与停止读取 / CLI login and stop | Sources/ReadyCheckApp/Services/ClaudeCodeCLIConnection.swift | apps/windows/src/services/connections.js |
| RC09 | Muse 网页连接和重置 / Web session and reset | Sources/ReadyCheckApp/Services/MuseConnection.swift | apps/windows/src/services/connections.js |
| RC10 | DeepSeek 余额与趋势 / Balance and consumption | Sources/ReadyCheckApp/Services/DeepSeekConnection.swift | apps/windows/src/services/balance-log.js |
| RC11 | Tripo Studio 网页积分 / Web credits | Sources/ReadyCheckApp/Services/TripoConnection.swift | apps/windows/src/services/studio.js |
| RC12 | 低额度、基线与去重 / Threshold and deduplication | Sources/ReadyCheckCore/Notifications/LowQuotaReminder.swift | apps/windows/src/services/reading-alerts.js |
| RC13 | 恢复、撤回和失败重试 / Recovery, withdrawal and retry | Sources/ReadyCheckCore/Notifications/QuotaRecoveryRequest.swift | apps/windows/src/services/reading-alerts.js |
| RC14 | 到期节点和 Credits 启用 / Expiry milestones and Credits | Sources/ReadyCheckCore/Notifications/QuotaReminder.swift | apps/windows/src/services/reminder-store.js |
| RC15 | 系统通知、历史筛选与跳转 / Notification history and routing | Sources/ReadyCheckApp/Views/ReminderHistoryView.swift | apps/windows/src/renderer.js |
| RC16 | 自动用卡授权、幂等和执行记录 / Redemption consent and ledger | Sources/ReadyCheckCore/Usage/ResetCreditAutomation.swift | apps/windows/src/services/automation.js |
| RC17 | 快捷显示和双环 / Connected services and dual rings | Sources/ReadyCheckApp/Views/AggregateCapsuleView.swift | apps/windows/src/capsule.js |
| RC18 | 气泡详情、固定、小时消耗 / Detail, pin and hourly usage | Sources/ReadyCheckApp/Views/AggregateCapsuleDetailView.swift | apps/windows/src/capsule.js |
| RC19 | 组件位置、吸附和全屏 / Position, docking and fullscreen | Sources/ReadyCheckApp/Windowing/AggregateCapsuleWindowController.swift | apps/windows/src/capsule-window.js |
| RC20 | 稍后显示与恢复 / Snooze and resume | Sources/ReadyCheckCore/WidgetSnoozePreference.swift | apps/windows/src/main.js |
| RC21 | 总览、用量与设置 / Overview, usage and settings | Sources/ReadyCheckApp/Views/SettingsView.swift | apps/windows/src/dashboard.js |
| RC22 | 双语、键盘和服务目录 / Languages, keyboard and catalog | Sources/ReadyCheckApp/Views/ServiceCatalogView.swift | apps/windows/src/dashboard.js |
| RC23 | 登录自启动和后台入口 / Launch at sign-in and background access | Sources/ReadyCheckApp/App/LaunchAtLoginInstallation.swift | apps/windows/src/main.js |
| RC24 | 版本检查及跳过 / Updates and skip | Sources/ReadyCheckCore/Updates/UpdateChecker.swift | apps/windows/src/services/updates.js |
| RC25 | 升级及重启后恢复凭据 / Credential continuity | Sources/ReadyCheckCore/Credentials/CredentialBridge.swift | apps/windows/src/services/token-store.js |
