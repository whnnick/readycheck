# ReadyCheck 0.8.9

Windows 桌面胶囊和任务栏常驻条独立启动。创建失败会自动重试，主窗口和托盘仍可操作。窗口创建等待上限延长至 30 秒，新增本地脱敏启动日志。Mac 保留现有功能和偏好。

启动日志位于 `%APPDATA%\com.readycheck.app\state-v2\startup.log`。仅记录 UTC 时间、固定组件和事件名称、耗时（毫秒）或退出码。保留当前文件和一份轮转备份，每份最多 32 KiB，不上传。

Windows x64 需要 WebView2。从托盘退出旧版，完整解压 ZIP，保留 service 文件夹，从新目录手动运行 ReadyCheck.exe 一次。同一 Windows 用户沿用 0.8.8 的浏览器配置。网站授权到期仍需登录。从 Electron 旧版首次迁移需重新连接账号。

Mac 需要 Apple 芯片和 macOS 14 或更高版本。从 DMG 将应用拖到“应用程序”。本版使用自签名，未经 Apple 公证。

[QA](QA.zh-CN.md) · [Parity](PARITY.md)
