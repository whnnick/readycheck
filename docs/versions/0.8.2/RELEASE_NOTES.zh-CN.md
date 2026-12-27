# ReadyCheck 0.8.2

[English](RELEASE_NOTES.md) · [功能检查](QA.zh-CN.md)

- Windows 在「设置」开启底部任务栏，与桌面胶囊共用快捷显示。横条使用透明窗口，借助 Windows PowerShell 只读检测主屏任务栏空位。空间不足、任务栏自动隐藏或系统阻止检测时收起。
- Windows 补齐应用和托盘图标、DeepSeek 分币种消耗趋势及双语控件。Codex 临期自动用卡默认关闭，开启需确认并匹配本机 CLI 账号。
- Mac 和 Windows 支持登录后后台启动。Codex 详情同时展示剩余、已用和每五分钟的消耗，跳过跨重置和长时间缺失的记录。
- Tripo Studio 读取网页剩余创作积分。若无法自动识别，按住 Option 或 Alt 点击积分数字。无需 API Key。
- Mac 包使用项目自签名，未经 Apple 公证。Windows 便携包请完整解压后启动。
