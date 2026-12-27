# Windows 0.8.1-dev.1 功能检查

[English](QA.md) · [Windows 使用说明](../../WINDOWS.zh-CN.md)

目标为对齐 Mac 0.8.0 的快捷显示与常用操作。公开稳定版仍是 0.8.0。

| 需求 | 检查方式和结果 |
| --- | --- |
| 气泡布局 | 已完成渲染检查。三行依次为 Codex 38% 5h、Muse 70% 7d、DeepSeek 6.72 CNY。Claude 登录后排第二，退出后隐藏。 |
| 交互 | 隔离 Electron 窗口检查四页导航、悬停、固定、Esc、全关和恢复。负坐标副屏夹取与贴边已通过逻辑测试。 |
| 连接 | 合成测试覆盖 Muse 来源检查、DeepSeek 更换失败与断开、Claude 状态行采样和换号。Claude 需要本机 claude.exe。断开只停止本应用监控。 |
| 提醒与历史 | 检查 Codex 按账号分开存储、低额和恢复、DeepSeek 分币种低额与重复抑制。未归属历史文件原样保留。 |
| 部分完成 | 主窗口提供总览、用量、通知记录、设置。详细卡片和用量趋势仍以 Codex 为主。 |
| 未完成 | Mac 的自动用重置卡、DeepSeek 消耗趋势及完整双语界面尚未对齐。 |

在 apps/windows 运行 npm run check、npm run smoke、npm run smoke:ui 和 npm run smoke:capsule。渲染检查使用 macOS 上的 Electron 与合成数据。

正式发布前需用 Windows 10/11 x64 实测解压运行、不同 DPI 屏间拖动和重启还原、系统通知、登录启动、四项真实连接及退出、Claude 独立控制台和会话结束。核对旧版升级后保留设置。以上为放行前检查项。
