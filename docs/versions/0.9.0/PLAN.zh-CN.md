# 0.9.0-dev.2 PLAN

[English](PLAN.md) · [Parity](PARITY.md) · [QA](QA.zh-CN.md)

Windows 开发版采用 Tauri 2 和系统 WebView2，复用现有界面与 Node 后台。Mac 保持原生实现。

完全退出旧版，完整解压，运行 ReadyCheck.exe。要求 Windows x64，已安装 WebView2 Runtime。首次启动复制偏好和本地历史。新目录使用 Windows DPAPI，Muse 和 Tripo 使用独立 WebView2 存储。请重新连接 Codex、DeepSeek 和网页账号，并按需重新授权自动用卡。旧版目录保持不变，可退出新版后回退。

Windows 构建使用 Node 24、Rust MSVC 和 PowerShell 7，在仓库根目录运行 scripts/package_windows_tauri.ps1。
