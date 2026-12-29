# 0.9.0-dev.1 QA

[English](QA.md) · [Parity](PARITY.md) · [Plan](PLAN.zh-CN.md)

Windows 开发版采用 Tauri 2 和系统 WebView2，复用现有界面与 Node 后台。Mac 保持原生实现。

隔离测试检查界面文件一致性、配置导入、旧目录保留、自动用卡默认关闭和后台双向通信。Windows 原生测试检查五项连接入口、胶囊、底部横条、DPAPI 和托盘恢复。仍需 Windows 11 实测任务栏、系统通知、混合缩放、休眠以及真实账号登录和续期。发布前逐行复核对照表。
