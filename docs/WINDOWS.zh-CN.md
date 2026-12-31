# ReadyCheck Windows 客户端

[English](WINDOWS.md) · [Windows QA](WINDOWS_QA.zh-CN.md) · [版本通道](../README.zh-CN.md#选择版本)

0.8.9 正式版使用 Tauri 2 和系统 WebView2。先退出旧版，再解压运行新版。首次从 Electron 版迁移会复制偏好和历史，凭据与网页登录需重新连接。 [0.8.9](versions/0.8.9/PLAN.zh-CN.md)

启动日志位于 `%APPDATA%\com.readycheck.app\state-v2\startup.log`。仅记录 UTC 时间、固定组件和事件名称、耗时（毫秒）或退出码。保留当前文件和一份轮转备份，每份最多 32 KiB，不上传。

[0.8.9 升级与恢复规则](versions/0.8.9/PLAN.zh-CN.md) · [实机检查](versions/0.8.9/QA.zh-CN.md)

解压后运行 ReadyCheck.exe。总览中登录各服务并勾选需要的行。在设置中选择气泡、置顶及 Codex 周期。旧极简模式会自动切换到气泡，原详细模式保留。未登录或全关闭时从托盘打开主窗口恢复。悬停预览，点击固定，Esc 收起。拖动气泡靠近屏幕边缘后松开即可贴边。

Windows x64 构建需要 WebView2 Runtime、Visual Studio C++ 构建工具、Windows SDK、Rust MSVC、Node 24 和 PowerShell 7。新凭据使用 DPAPI，网页登录使用独立 WebView2 配置目录。授权和额度请求由本地 Node 服务执行。

```powershell
cd apps/windows
npm ci
npm run check
npm run check:tauri
npm run package:win
```

`dist/windows/ReadyCheck-<version>-windows-x64-portable.zip` → `ReadyCheck-win32-x64/ReadyCheck.exe`

Windows x64 需要 WebView2。从托盘退出旧版，完整解压 ZIP，保留 service 文件夹，从新目录手动运行 ReadyCheck.exe 一次。同一 Windows 用户沿用 0.8.7 的浏览器配置。网站授权到期仍需登录。从 Electron 旧版首次迁移需重新连接账号。

[QA](versions/0.8.9/QA.zh-CN.md) · [Windows QA](WINDOWS_QA.zh-CN.md)
