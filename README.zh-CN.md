<p align="center"><a href="README.md">English</a> · 简体中文</p>

<h1 align="center">ReadyCheck</h1>
<p align="center"><strong>Codex 还剩多少额度，什么时候重置，一眼看清。</strong></p>
<p align="center">以 Codex 为核心的轻量、免费、开源监控工具：额度、Token 用量、账户权益与提醒。</p>
<p align="center"><a href="https://github.com/whnnick/readycheck/tree/v0.8.8"><img src="https://img.shields.io/badge/source-0.8.8-3979ef" alt="源码 0.8.8"></a> <a href="docs/INSTALL.zh-CN.md"><img src="https://img.shields.io/badge/macOS-14%2B-172333" alt="macOS 14+"></a> <a href="LICENSE"><img src="https://img.shields.io/github/license/whnnick/readycheck" alt="MIT 许可"></a></p>
<p align="center"><a href="#从这里开始">从这里开始</a> · <a href="docs/versions/0.8.8/RELEASE_NOTES.zh-CN.md">当前更新</a> · <a href="docs/versions/0.8.8/QA.zh-CN.md">验收与边界</a> · <a href="docs/VERSIONS.md">版本索引</a></p>

Windows x64 需要 WebView2 Runtime。先退出旧版，将 ZIP 完整解压到新目录，保留 service 文件夹，运行 ReadyCheck.exe。首次从 Electron 版迁移时复制偏好和历史。请重新连接 Codex、DeepSeek、Muse 和 Tripo Studio，按需重新授权自动用卡。Claude Code 继续读取本地 CLI。旧数据保留，回退时先退出新版。

[0.8.8 · Windows 稳定性](docs/versions/0.8.8/PLAN.zh-CN.md)

**ReadyCheck 0.8.8** Windows 启动时遇到网络故障，Muse 和 Tripo Studio 会保留会话并重试。移动目录后手动启动一次即可更新已有自启动路径。唤醒时合并连续刷新，恢复已到期的“稍后显示”。Mac 保持原有功能。 [发布说明](docs/versions/0.8.8/RELEASE_NOTES.zh-CN.md)

<img src="docs/versions/0.7.0/evidence/0.7.0-aggregate-overview-zh-CN.png" width="470" alt="聚合胶囊与侧边详情合成界面，数值均为测试数据" />

[双端功能对照表](docs/PARITY.md)

## 选择版本

| 通道 | 版本 | 获取方式 |
| --- | --- | --- |
| 稳定发布通道 | 0.8.8 | [Mac DMG](https://github.com/whnnick/readycheck/releases/download/v0.8.8/ReadyCheck-0.8.8-macos.dmg) · [Windows ZIP](https://github.com/whnnick/readycheck/releases/download/v0.8.8/ReadyCheck-0.8.8-windows-x64-portable.zip) |
| **公开源码** | **0.8.8** | [源码 tag](https://github.com/whnnick/readycheck/tree/v0.8.8) · [发布说明](docs/versions/0.8.8/RELEASE_NOTES.zh-CN.md) |
| **Windows 预览版** | 0.8.1-dev.1 | [Windows x64 ZIP](https://github.com/whnnick/readycheck/releases/download/v0.8.1-dev.1/ReadyCheck-0.8.1-dev.1-windows-x64-portable.zip) |

两端安装包与验收记录见[QA](docs/versions/0.8.8/QA.zh-CN.md).

<p align="center"><img src="docs/versions/0.7.0/evidence/0.7.0-codex-overview-zh.png" alt="ReadyCheck 0.7.0 原生 Codex 总览：5小时与7天剩余额度、重置节点及本机历史；合成数据" width="760"></p>
<p align="center"><sub>0.7.0 Codex 界面。所有截图均使用合成数据，不是真实账户。</sub></p>

## 围绕 Codex 的日常使用

| 关心的问题 | ReadyCheck 提供什么 |
| --- | --- |
| 还能用多少？ | 同时查看 5 小时、7 天等实际返回的额度窗口、剩余比例与可用状态。 |
| 什么时候恢复？ | 重置时间与倒计时、下一事件，以及根据当前周期本机采样显示的使用节奏；样本不足时明确说明。 |
| 最近用了多少？ | 总览查看本机额度减少，用量页查看接口返回的每日 Token 统计；支持历史范围与柱条悬停提示。 |
| 账户有哪些权益？ | 套餐、订阅有效期、Credits、重置卡数量与到期记录；账户与权益默认展开，仍可手动折叠。 |
| 什么时候需要留意？ | 低额度、实际恢复和卡片到期提醒，以及通知历史；凭据恢复后撤回旧警告，同一卡片异常避免重复提醒。 |
| 是否自动用卡？ | 独立、按账号授权的临期卡片尝试，与只读刷新、到期提醒分开。[用卡规则](docs/versions/0.3.0/RESET_CARD_AUTOMATION.zh-CN.md)。 |

账户字段以实际返回的数据为准，缺失值不补造。ReadyCheck 不会自动停止或恢复 Codex 任务。

## Codex 随手看，不必一直开主窗口

<table>
<tr><th>Codex 悬浮胶囊</th><th>Codex 刘海详情</th></tr>
<tr><td align="center"><img src="docs/versions/0.7.0/evidence/dev28-codex-capsule-zh.png" alt="当前 Codex 胶囊展开视图：额度、重置与近一小时趋势；合成数据" width="360"></td><td align="center"><img src="docs/versions/0.7.0/evidence/dev28-codex-notch-zh.png" alt="当前 Codex 刘海展开详情；合成数据" width="360"></td></tr>
</table>

- **选择顺手的入口。** 菜单栏、悬浮胶囊/贴边、信息卡片或点击展开的刘海，保留记忆位置及显示控件。
- **需要时展开。** 悬停或普通点击胶囊只预览；显式固定按钮保持展开，点击内容保留选择。固定展开与窗口置顶独立。
- **从摘要回到详情。** 在小窗中刷新、查看提醒或打开 ReadyCheck 主窗口，继续检查额度、历史与账户权益。

## 补充支持：DeepSeek API 余额

macOS 还支持独立的 DeepSeek API Key 连接：按币种显示官方余额、赠送/充值分项、最近成功读取时间，以及本机观测的余额减少。提供余额胶囊、贴边与刘海布局；余额阈值提醒需要显式开启，并按连接与币种隔离。

<p align="center"><img src="docs/versions/0.7.0/evidence/dev28-balance-expanded.png" alt="补充能力：DeepSeek 原生余额详情与本机观测减少；合成数据" width="440"></p>

## 补充支持：Meta Muse 应用周额度

在**设置 → 连接 → Muse** 中打开独立登录窗口，登录后点击“完成并读取额度”。提供周剩余额度、重置、套餐及服务端提供的额外额度/续期标签，每分钟自动刷新，支持总览、菜单栏、胶囊、贴边、卡片与刘海。此连接面向 muse.ai 个人助手，当前不含逐日 Token 历史或 Muse 专属提醒。

## Claude Code 会话额度

在 **设置 → 连接 → Claude Code** 使用官方 CLI 登录，选择工作目录并启动会话。首次回复后，ReadyCheck 从这次会话的状态栏读取订阅额度，每分钟检查一次。退出会话或停止读取会清除读数，退出登录后胶囊自动隐藏该服务。

## 单位和来源说清楚

- **额度：**剩余百分比与本机减少的百分点。80% 降到 70% 是减少 10 个百分点，不是 Token 数量。
- **Token：**Codex 返回的数量，按 UTC 自然日统计；与额度百分比没有固定换算关系。
- **余额：**带币种的金额。本机减少只是观察，不是官方费用或 Token 账单；充值、退款和赠送到期均可能影响余额。不用百分比进度条暗示余额上限。

未采样区间留空；过期/失败读数保留状态和原时间，不当作新鲜零值。历史按账号或连接隔离，无法确认归属的旧历史单独保留。

## 从这里开始

1. 下载上方 **Mac DMG**，打开后将 ReadyCheck.app 复制到“应用程序”。
2. 在**设置 → 连接**中登录 Codex，需要时完成正常 macOS 钥匙串提示。DeepSeek 用户可另行添加 API Key 连接。
3. 在**设置 → 显示**中选择入口，在**设置 → 提醒**中独立配置提醒。

[Mac 安装与升级](docs/INSTALL.zh-CN.md) · [Windows 指南](docs/WINDOWS.zh-CN.md)

## 平台与验证

| 平台 | 当前范围 |
| --- | --- |
| **macOS / Apple silicon / 14+** | Codex、Claude Code、Muse、DeepSeek、Tripo Studio [验收](docs/versions/0.8.8/QA.zh-CN.md) |
| **macOS + Windows x64** | 0.8.8 · Windows 启动时遇到网络故障，Muse 和 Tripo Studio 会保留会话并重试。移动目录后手动启动一次即可更新已有自启动路径。唤醒时合并连续刷新，恢复已到期的“稍后显示”。Mac 保持原有功能。 [QA](docs/versions/0.8.8/QA.zh-CN.md) |

其他账号、全部显示/Spaces/全屏组合、系统登录及每种真实提醒边界尚未全面验收，实际证据和发布门槛见[黑盒检查](docs/versions/0.7.0/QA.zh-CN.md)。

## 隐私

普通刷新读取已授权服务数据，不发送模型生成请求。Mac API/OAuth 凭据存于 Keychain，Muse 网页登录保存在独立 WebKit 会话中；Windows 使用 DPAPI，首次迁移后需重新登录。DeepSeek 凭据与 Codex 独立，本机历史保留身份边界。不要在 Issue 或截图中分享 Key、OAuth 回调 URL 或原始账号响应。

ReadyCheck 不会自动停止或恢复 Codex 任务；可选用卡需单独授权。ReadyCheck 与 OpenAI、DeepSeek、Meta 无隶属关系，相关名称与标识归其所有者。

## 构建与参与

macOS 源码需要兼容 Swift 6 的工具链和 macOS 14+：

```bash
swift test
scripts/build_and_run.sh
```

分发安装包遵循[发布流程](docs/RELEASE.zh-CN.md)；Windows 使用 Node.js 22.12–24 和现有打包脚本。另见[贡献指南](CONTRIBUTING.md)与[安全政策](SECURITY.md)。

[0.8.0 Claude Code 计划](docs/versions/0.8.0/PLAN.zh-CN.md) · [0.7.0 计划](docs/versions/0.7.0/PLAN.zh-CN.md) · [技术范围](docs/versions/0.7.0/TECHNICAL.zh-CN.md) · [更新日志](CHANGELOG.zh-CN.md) · [版本归档](docs/VERSIONS.md) · [问题反馈](https://github.com/whnnick/readycheck/issues) · [MIT 许可](LICENSE)
