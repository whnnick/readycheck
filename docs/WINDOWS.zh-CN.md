# ReadyCheck Windows 客户端

[English](WINDOWS.md) · [Windows QA](WINDOWS_QA.zh-CN.md) · [版本通道](../README.zh-CN.md#选择版本)

**0.8.2** Windows 任务栏横条与桌面胶囊共用快捷显示，补齐程序和托盘图标。双端登录时后台启动，Codex 弹窗显示已用比例和近一小时消耗。两端支持 Tripo Studio 网页创作积分。 [功能检查](versions/0.8.2/QA.zh-CN.md)

解压后运行 ReadyCheck.exe。总览中登录各服务并勾选需要的行。在设置中选择气泡、置顶及 Codex 周期。旧极简模式会自动切换到气泡，原详细模式保留。未登录或全关闭时从托盘打开主窗口恢复。悬停预览，点击固定，Esc 收起。拖动气泡靠近屏幕边缘后松开即可贴边。

## 当前版本

- 当前稳定正式版下载为 **0.8.2**，见[下载表](../README.zh-CN.md#选择版本)。
- 0.8.2 已提供源码标签及两端安装包。
- Windows 运行器上的 check/smoke/UI-smoke 及原生 Electron 本机代理测试通过。原报 OAuth 403 的电脑仍无法进行真实账号复现。[CI 证据](https://github.com/whnnick/readycheck/actions/runs/42935175540)。

## 使用便携包

1. 下载已发布的 Windows x64 ZIP，并完整解压。
2. 运行 `ReadyCheck-win32-x64\ReadyCheck.exe`。
3. 在浏览器完成 Codex OAuth 后刷新；缺 token/账号、请求失败或响应无效时，额度百分比保持不可用。

凭据使用 Electron safeStorage 加密落盘。现有客户端包含额度刷新、账号状态、本机历史、提醒、托盘以及气泡/详细 Widget；不通过模型生成请求测试连接。

OAuth/额度请求使用 Electron 系统网络。已报告的令牌请求 **403 仍未在受影响的 Windows 环境复测**；浏览器可访问不等于应用网络路径相同。不能据此宣称修复，排查见 [Windows QA](WINDOWS_QA.zh-CN.md)。

## 从源码构建

使用 Node.js **22.12–24**（当前打包脚本以 24 验证）：

```bash
cd apps/windows
npm ci
npm run check
npm run smoke
npm run smoke:ui
npm start
```

在仓库根目录打包：

```bash
scripts/package_windows_portable.sh
```

若系统 Node 更新，可用 `READYCHECK_NODE_BIN` 指定兼容可执行文件。脚本产出 `dist/windows/ReadyCheck-<version>-windows-x64-portable.zip`，验证后移除中间应用目录；当前流程不提供 Windows 安装器。

真实托盘、拖动/置顶、OAuth 回调、刷新、通知及加密存储检查仍需按[黑盒手册](WINDOWS_QA.zh-CN.md)在 Windows 完成，不能用 Mac 结果代替。
