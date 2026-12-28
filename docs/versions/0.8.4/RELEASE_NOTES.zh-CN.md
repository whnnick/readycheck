# ReadyCheck 0.8.4

修复 Windows 启动时 Muse 尚未加载就提示登录的问题。Mac 使用固定签名的凭据组件，减少升级后重复授权。

- Windows 保留 Muse 已有的独立网页存储，读取成功后立即写盘。开机离线时，下次刷新重试网页。主动断开仍清除会话。网站只允许本次会话或登录过期时仍需登录。
- Mac 继续使用原有 Codex 与 DeepSeek 钥匙串项目。首次升级如有提示，在设置 → 连接中分别重试读取。确认来自 ReadyCheck 的 CredentialService 后，可选择“始终允许”。无需删除旧凭据。
- 使用隔离的模拟数据做升级和重启测试。未使用真实 Muse 账号重启 Windows，未代用户授权旧钥匙串。

Apple silicon、macOS 14 及以上，本地签名，未经 Apple 公证。Windows x64 便携包未签名，完整解压后运行。

[QA](QA.zh-CN.md) · [Mac + Windows](PARITY.md)
