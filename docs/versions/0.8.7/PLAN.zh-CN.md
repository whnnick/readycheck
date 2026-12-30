# 0.8.7

[QA](QA.zh-CN.md) · [Parity](PARITY.md) · [Notes](RELEASE_NOTES.zh-CN.md)

Windows 改用 Tauri 2 和系统 WebView2，保留原界面和本地 Node 后台。任务栏常驻条在窗口层级变化时检查遮挡，避开可识别的播放器窗口。Mac 延续原生界面、钥匙串组件和偏好。

Windows x64 需要 WebView2 Runtime。先退出旧版，将 ZIP 完整解压到新目录，保留 service 文件夹，运行 ReadyCheck.exe。首次从 Electron 版迁移时复制偏好和历史。请重新连接 Codex、DeepSeek、Muse 和 Tripo Studio，按需重新授权自动用卡。Claude Code 继续读取本地 CLI。旧数据保留，回退时先退出新版。

Mac 需要 Apple silicon 和 macOS 14 或更高版本。打开 DMG 并拖入应用程序。使用本地自签名，未经 Apple 公证。
