# ReadyCheck 0.8.0 Claude Code 额度计划

[English](PLAN.md) · [验收记录](QA.zh-CN.md) · [版本索引](../../VERSIONS.md)

让同时使用 Codex 和 Claude Code 的 Mac 用户，在聚合胶囊里看到双方的 5 小时和 7 天剩余额度、重置时间及最后采样时间。

- 使用 Claude Code 官方状态栏的订阅额度字段。用户主动启用采样，原状态栏继续收到完整输入。ReadyCheck 只需要两个额度窗口和采样时间。
- 允许两个窗口独立缺失。没有样本、上次样本过期、窗口等待新读数分别可见。到达重置时间后等待新样本确认实际额度。
- 保留 Codex、Muse、DeepSeek 的现有入口。先验收 Claude Code 的连接设置、聚合胶囊和详情。
- 安装版验收覆盖首次连接、正常读取、会话退出、关闭采样和切换账号。切换账号必须清除旧读数。无法确认读数归属时，隐藏相关数据，等待重新绑定或可信的新样本。

状态栏会在收到首次 API 响应后才可能提供额度。官方字段未提供可用于绑定的账号标识。采用哪种绑定方式，需根据真实会话和切换账号实测决定。样例探针记录和待验项目见 QA。 [Anthropic 状态栏文档](https://code.claude.com/docs/en/statusline#rate-limit-usage)
