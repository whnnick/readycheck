# ReadyCheck 0.8.9

[Plan](PLAN.zh-CN.md) · [QA](QA.zh-CN.md) · [Parity](PARITY.md) · [Retention](RETENTION.md) · [Notes](RELEASE_NOTES.zh-CN.md)

Windows 桌面胶囊和任务栏常驻条独立启动。创建失败会自动重试，主窗口和托盘仍可操作。窗口创建等待上限延长至 30 秒，新增本地脱敏启动日志。Mac 保留现有功能和偏好。

RC18、RC19、RC23。正常启动、移目录、后台登录、清理后重开之外，分别模拟桌面组件创建延迟 16 秒和 32 秒，首次创建任务栏失败。等待期间检查托盘与主窗状态请求，确认任务栏重试成功、超时后复用迟到的窗口。每个组件独立按 1、2、4 秒递增重试，最长间隔 30 秒。退出后不再重试。

启动日志位于 `%APPDATA%\com.readycheck.app\state-v2\startup.log`。仅记录 UTC 时间、固定组件和事件名称、耗时（毫秒）或退出码。保留当前文件和一份轮转备份，每份最多 32 KiB，不上传。
