# ReadyCheck 0.8.0

[English](RELEASE_NOTES.md)

Mac 聚合胶囊会显示已登录并勾选的 Claude Code。点开查看 5 小时和 7 天剩余额度、重置时间及上次读取时间。

## 使用说明

在 **设置 → 连接 → Claude Code** 使用官方 CLI 登录，选择工作目录并启动会话。首次回复后，ReadyCheck 从这次会话的状态栏读取订阅额度，每分钟检查一次。退出会话或停止读取会清除读数，退出登录后胶囊自动隐藏该服务。

- 需要已安装的 Claude Code 和可用的 Claude 订阅。登录会打开终端和浏览器。会话中的模型请求按你的套餐计量。
- 本次会话临时使用状态栏配置，已有的用户级状态栏命令继续接收输入。ReadyCheck 仅将额度与时间写入本地读数文件。旧读数超过五分钟或到达重置时间时隐藏百分比。
- 快捷显示可单独隐藏 Claude Code。Codex、Muse 和 DeepSeek 沿用各自的连接与显示选择。

## 下载

macOS 14+ 的 DMG 使用 ReadyCheck 自签名，未经 Apple 公证。Windows x64 便携 ZIP 继续提供 Codex 客户端。
