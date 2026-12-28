# 0.8.3 macOS 旧功能复核 / Retention review

[QA](QA.md) · [验收](QA.zh-CN.md) · [Baseline / 基线](../0.3.0/FEATURE_RETENTION.json)

对比 0.8.2 公开源码 9fc2a4c。各行列出复查入口和已运行的相关测试组，沿用原存储，未迁移历史或删除原偏好。A04 新增独立偏好，缺省自动，E09 增加 15 分钟，原 30/60 分钟有效。其余沿用上一版行为。相关测试并不覆盖每项人工操作，系统与账号限制见 QA。

Compared with 0.8.2 at 9fc2a4c. Each row identifies the entry and a related passing suite. Existing storage is retained without history migration or preference deletion. A04 adds a separate default-auto preference. E09 adds 15 minutes alongside 30 and 60. Other behavior follows the previous release. Suite coverage does not imply manual execution of every step. See QA for system and account limits.

| ID | 入口 / Entry | 行为 / Behavior | 测试 / Suite |
|---|---|---|---|
| A01 | 总览／桌面／菜单栏 / Overview / desktop / menu | 5小时额度百分比、进度与未知态 / 5-hour percentage, progress and unknown state | BubbleQuotaDisplayTests |
| A02 | 总览／桌面／菜单栏 / Overview / desktop / menu | 7天额度百分比、进度与未知态 / 7-day percentage, progress and unknown state | BubbleQuotaDisplayTests |
| A03 | 总览／紧凑额度行 / Overview / compact rows | 距重置倒计时与完整重置日期时间 / Reset countdown and full date/time | QuotaResetCountdownTests |
| A04 | 设置→显示／刘海详情 / Settings → Display / notch details | 自动／指定主显示额度，缺失不偷换、选择持久化 / Automatic / explicit primary selection; missing stays unknown; persisted choice | AggregateCapsuleTests |
| A05 | 总览／紧凑入口 / Overview / compact surfaces | 普通使用允许、受限原因及额度不足状态 / Ordinary-use eligibility, limit reasons and low-quota status | QuotaModelsTests |
| A06 | 数据状态弹窗 / Data status popover | 数据来源、上次成功／尝试时间与故障说明 / Source, last success/attempt and diagnostics | CurrentReadoutStateTests |
| A07 | 各刷新入口 / Refresh controls | 手动刷新、刷新中防重入及安全只读刷新 / Manual refresh, busy-state protection and read-only access | QuotaStoreTests |
| A08 | 设置→通用／应用生命周期 / Settings → General / lifecycle | 固定一分钟及唤醒刷新 / Fixed minute and resume refresh | RefreshSchedulerTests |
| B01 | 总览→账户与权益 / Overview → Account & benefits | 套餐名称、未知值不猜测 / Plan name and explicit unknown values | CodexUsageParserTests |
| B02 | 总览→账户与权益 / Overview → Account & benefits | 订阅有效期、过期日期标历史记录 / Subscription validity and historical dates | CodexUsageParserTests |
| B03 | 总览→账户与权益 / Overview → Account & benefits | 订阅日期缺失时的账单查看链接 / Billing link when subscription date is missing | MainWindowTests |
| B04 | 总览→账户与权益 / Overview → Account & benefits | Credits数字、无限与未提供分别表示 / Credits number, unlimited and missing remain distinct | CodexUsageParserTests |
| B05 | 总览→账户与权益 / Overview → Account & benefits | 主动重置次数：零与未知分开 / Available resets: zero distinct from unknown | CodexUsageParserTests |
| B06 | 总览→账户与权益 / Overview → Account & benefits | 每次重置到期时间、部分缺失占位及GMT+8 / Each reset expiration, partial missing values and GMT+8 | QuotaModelsTests |
| C01 | 总览→额度消耗 / Overview → Consumption | 本机额度消耗24小时／7天／30天范围 / Local consumption: 24 hours / 7 days / 30 days | LocalQuotaUsageChartTests |
| C02 | 总览→额度消耗 / Overview → Consumption | 历史图选择不同额度窗口 / Select quota window in history | LocalQuotaUsageChartTests |
| C03 | 总览→额度消耗 / Overview → Consumption | 额度柱子悬停／点击、时段与百分点提示及边界 / Quota bar hover/click, interval/point tooltip and boundaries | LocalQuotaUsageChartTests |
| C04 | 总览／历史存储 / Overview / history storage | 历史按账号隔离、A→B→A与旧历史保全 / Account-isolated history, A→B→A and legacy preservation | AccountHistoryTests |
| C05 | 额度聚合与Widget图 / Aggregation / Widget chart | 重置、回升、无效／缺失及长间隔不计为消耗 / Exclude resets, increases, invalid/missing readings and long gaps | QuotaUsageAggregationTests |
| C06 | Token用量页 / Token usage page | 官方每日Token图：7／30／90天范围 / Official daily Token chart: 7/30/90-day ranges | MainWindowTests |
| C07 | Token用量页 / Token usage page | 累计Token、单日峰值与连续使用天数 / Lifetime Tokens, daily peak and streak | TokenUsageComparisonTests |
| C08 | Token用量页 / Token usage page | 今天／昨天及两段7天比较、覆盖不足与零基线 / Today/yesterday and week comparisons; missing coverage and zero baseline | TokenUsageComparisonTests |
| C09 | Token用量页 / Token usage page | Token按UTC日期统计、柱子详情、缺失不填零且不换算额度 / UTC Token dates, bar details, missing stays unknown and no quota conversion | TokenUsageComparisonTests |
| D01 | 设置→提醒 / Settings → Reminders | 关闭／5%／10%／20%低额度提醒 / Off / 5% / 10% / 20% low-quota options | LowQuotaReminderTests |
| D02 | 低额度求值／通知 / Low-quota evaluator / notifications | 实际跨线、首次基线、同账号窗口周期去重及失败重试 / Observed crossing, first baseline, account/window/cycle deduplication and retry | LowQuotaReminderTests |
| D03 | 设置→提醒／恢复求值 / Settings → Reminders / recovery | 恢复提醒开关、实际恢复确认、非单纯等时钟 / Recovery toggle and observed recovery, not clock-only | QuotaRecoveryReminderTests |
| D04 | 通知服务／记录 / Notification service / history | 恢复通知继续使用后撤回、取消保护与重启去重 / Recovery withdrawal after consumption, cancellation and restart deduplication | QuotaRecoveryReminderTests |
| D05 | 后台提醒／通知历史 / Background reminders / history | 主动重置到期前72／48／24／12小时提醒 / Reset-expiration reminders at72/48/24/12 hours | QuotaReminderTests |
| D06 | 后台提醒／通知历史 / Background reminders / history | 耗尽后检测到Credits开始消耗时提醒 / Alert on observed Credits consumption after exhaustion | QuotaReminderTests |
| D07 | 设置→提醒 / Settings → Reminders | 真实通知权限／样式状态与系统设置入口 / Actual notification permission/style and system settings link | NotificationReadinessTests |
| D08 | 设置→提醒 / Settings → Reminders | 测试通知、投递状态与通知中心核验 / Test notification, delivery state and Notification Center verification | QuotaNotificationServiceTests |
| D09 | 设置→提醒→通知记录 / Settings → Reminders → History | 通知记录摘要、全部记录及成功／失败／撤回状态持久化 / History summary/full list and persisted delivery/failure/withdrawal states | NotificationHistoryPresentationTests |
| E01 | 桌面／设置→显示 / Desktop / Settings → Display | 统一悬浮Widget的圆球与细窄竖条两种位置形态 / Adaptive floating Widget: bubble and slim edge forms | EdgeRailWidgetTests |
| E02 | 悬浮Widget / Floating Widget | 左右贴边、首次直接向内拖动及位置保存 / Both edges, first direct inward drag and frame persistence | FloatingWidgetDragTests |
| E03 | Widget详情 / Widget details | 预览及显式固定 / Preview and explicit pin | AggregateCapsuleTests |
| E04 | Widget详情 / Widget details | Widget双额度与最近1小时／每柱5分钟消耗图 / Both quotas and last-hour chart with5-minute bars | CapsuleUsageTests |
| E05 | 信息卡片 / Information card | 卡片标题自由拖动、按钮独立、位置保存 / Card title drag, independent buttons and saved position | FloatingWidgetDragTests |
| E06 | 设置→显示／卡片切换 / Settings → Display / card switcher | 卡片精简／详细显示模式 / Minimal / detailed card modes | BubbleWidgetPanelTests |
| E07 | 设置／菜单栏／Widget菜单 / Settings / menu / Widget context menu | Widget显示／隐藏、重启保持及隐藏后的恢复入口 / Show/hide, restart persistence and recovery entry | WidgetVisibilityLifecycleTests |
| E08 | 设置→显示 / Settings → Display | 窗口置顶独立于固定展开和自由移动 / Always-on-top independent from pinning and movement | BubbleWindowControllerTests |
| E09 | 设置→显示／桌面控制 / Settings → Display / desktop controls | 暂时隐藏 15、30、60 分钟及恢复 / Snooze 15, 30, 60 minutes and restore | WidgetSnoozePreferenceTests |
| E10 | 设置→显示 / Settings → Display | 重置Widget位置与无效／离屏位置恢复 / Reset position and recover invalid/offscreen geometry | BubbleWidgetPlacementTests |
| E11 | 设置→显示／窗口策略 / Settings → Display / window policy | 全屏隐藏／返回恢复与现有Spaces层级策略 / Hide in fullscreen / restore and existing Spaces policy | WidgetSpaceBehaviorTests |
| E12 | 设置→显示／刘海 / Settings → Display / notch | 刘海开关、设备可用性、连接物理刘海且只点击展开 / Notch visibility/availability, physical attachment and click-only expansion | NotchWindowControllerTests |
| E13 | 刘海详情 / Notch details | 刘海额度选择、未知态、详情、打开总览与外部／Esc收起 / Notch selection, unknown state, details, open Overview and outside/Escape dismiss | NotchStatusViewTests |
| F01 | 菜单栏 / Menu bar | 菜单栏图标状态、双额度／重置及账号摘要 / Status item, both quotas/reset and account summary | MainWindowTests |
| F02 | 菜单栏 / Menu bar | 菜单栏数据状态、刷新及打开主窗口 / Menu diagnostics, refresh and open main window | MainWindowTests |
| F03 | 菜单栏 / Menu bar | 菜单栏Widget开关与提醒入口 / Menu Widget toggle and reminder entry | MainMenuTests |
| F04 | 菜单栏→更多 / Menu → More | 更多菜单：显示／连接／通用／关于／退出 / More menu: Display / Connection / General / About / Quit | MainMenuTests |
| G01 | 设置→连接 / Settings → Connection | 单一 OAuth 身份 / Single OAuth identity | ConnectionReloadTests |
| G02 | 设置→连接 / Settings → Connection | 连接、取消授权、更换授权与断开 / Connect, cancel authorization, replace sign-in and disconnect | CodexOAuthTests |
| G03 | 设置→连接 / Settings → Connection | 浏览器回调自动完成及粘贴回调URL兜底 / Automatic browser callback and manual callback-URL fallback | CodexOAuthTests |
| G04 | 连接／数据状态 / Connection / data status | 读取已有钥匙串失败后的主动重试，不强制重登 / User-initiated Keychain retry without forced re-login | KeychainReadInteractionTests |
| G05 | 设置→连接 / Settings → Connection | 本机连接重试、事件监控状态与故障指引 / Local reconnect, monitor state and recovery guidance | CodexAppServerRateLimitMonitorTests |
| G06 | 断开流程／历史存储 / Disconnect flow / history storage | 断开不误删其他来源凭据或既有账号历史 / Disconnect preserves unrelated credentials and account history | AccountHistoryTests |
| H01 | 设置→通用／系统菜单 / Settings → General / native menu | 中英文界面、系统菜单同步及语言持久化 / Bilingual UI/native menus and persisted language | LocalizationServiceTests |
| H02 | 设置→通用 / Settings → General | 开机启动开关、安装位置诊断与系统批准入口 / Launch-at-login toggle, installation diagnostics and approval entry | LaunchAtLoginInstallationTests |
| H03 | 设置→通用／更新条 / Settings → General / update banner | 自动／手动检查更新、提醒／关闭及下载链接 / Automatic/manual update checks, prompt/dismiss and download link | UpdateCheckerTests |
| H04 | 侧栏／通用／菜单栏／系统菜单 / Sidebar / General / menu bar / app menu | 常驻关于入口、版号、更新重点、完整说明与产品信息 / Persistent About, version, highlights, full notes and product information | MainWindowTests |
| H05 | 窗口／应用菜单 / Window / app menu | 关闭主窗口继续运行、重新打开与明确退出 / Close window keeps running, reopen and explicit quit | MainMenuTests |
| H06 | 系统菜单／窗口 / Native menu / windows | 原生全屏快捷键、视图菜单导航及Esc语义 / Native fullscreen shortcut, View navigation and Escape behavior | NavigationFocusAppearanceTests |
| I01 | 升级／持久化 / Upgrade / persistence | 保留既有偏好、位置、连接方式、阈值与历史迁移备份 / Preserve preferences, frames, connection mode, thresholds and history backups | WidgetVisibilityPreferenceTests |
| I02 | 凭据存储 / Credential storage | 钥匙串串行安全读取、后台不暗弹授权、不放宽访问控制 / Serialized Keychain access, no hidden prompts or weakened access control | CredentialStoreTests |
| I03 | 额度存储／来源切换 / Quota store / account switching | 同账号网络失败保留旧时间／缓存标记；不跨账号复用或触发新提醒 / Same-account stale cache/original timestamp; no cross-account reuse or fresh alerts | QuotaStoreTests |
| I04 | 连接与刷新 / Connection / refresh | 旧读取不覆盖新连接，新刷新不被旧请求阻挡或清除 / Late reads cannot override a new connection or block/clear its refresh | ConnectionReloadTests |
