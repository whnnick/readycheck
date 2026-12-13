import SwiftUI
import ReadyCheckCore

struct ClaudeCodeConnectionControls: View {
    let model: ReadyCheckAppModel

    private var connection: ClaudeCodeCLIConnection { model.claudeCodeCLIConnection }
    private var zh: Bool { model.language == .zhCN }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Label("Claude Code", systemImage: "terminal.fill")
                .font(.headline)
            Text(zh
                ? "使用 Claude Code 官方登录。首次登录会打开终端和浏览器。登录后从这里启动会话，读取该会话状态栏的 5 小时和 7 天额度。"
                : "Use the official Claude Code sign-in. Terminal and your browser handle the login. Start a session here to read its 5-hour and 7-day status line limits.")
                .font(.callout).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            Text(connection.statusLabel(chinese: zh))
                .font(.callout.weight(.semibold))
                .accessibilityIdentifier("claudeCode.login.status")
            HStack {
                if connection.executable != nil {
                    if connection.status == .subscriptionLogin {
                        let source = model.claudeCodeCapsuleSource
                        if source.session != nil {
                            Button(zh ? "停止读取" : "Stop reading", action: source.stop)
                        } else if connection.account != nil {
                            Button(zh ? "选择目录并启动会话…" : "Choose folder and start session…") {
                                source.start(model: model)
                            }
                        }
                    } else {
                        Button(zh ? "登录 Claude Code" : "Sign in to Claude Code", action: connection.openLogin)
                            .accessibilityIdentifier("claudeCode.login.open")
                    }
                    Button(zh ? "重新检查登录" : "Check login again") { Task { await model.refreshClaudeCodeLogin() } }
                        .disabled(connection.isChecking)
                        .accessibilityIdentifier("claudeCode.login.refresh")
                } else {
                    Link(zh ? "安装 Claude Code" : "Install Claude Code",
                         destination: URL(string: "https://code.claude.com/docs/en/quickstart")!)
                    Button(zh ? "选择已安装的 CLI…" : "Choose installed CLI…") {
                        connection.chooseExecutable {
                            model.claudeCodeCapsuleSource.stop()
                            Task { await model.refreshClaudeCodeLogin() }
                        }
                    }
                    .accessibilityIdentifier("claudeCode.login.choose")
                }
            }
            if connection.status == .subscriptionLogin {
                let source = model.claudeCodeCapsuleSource
                if connection.account == nil {
                    Text(zh ? "无法识别当前账号，请检查 Claude Code 登录。" : "Check your Claude Code login to identify the account.")
                } else if source.launchFailed {
                    Text(zh ? "启动失败，请检查终端和 Claude Code 状态栏配置。" : "Check Terminal and your Claude Code status line configuration.")
                } else {
                    Text(source.statusLabel(chinese: zh))
                    Text(zh ? "首次回复后可读取额度，每分钟检查一次。退出会话或停止读取会清除读数。"
                            : "Usage can appear after the first response. Checked every minute and cleared when the session or monitoring ends.")
                        .font(.callout).foregroundStyle(.secondary)
                }
            } else if connection.loginOpenFailed {
                Text(zh ? "无法打开登录窗口。请确认终端可用，再重试。"
                        : "Could not open the login window. Check that Terminal is available and try again.")
                    .font(.callout).foregroundStyle(.secondary)
            } else if connection.didOpenLogin {
                Text(zh ? "在浏览器完成登录后，回来点「重新检查登录」。"
                        : "After signing in in your browser, return and select Check login again.")
                    .font(.callout).foregroundStyle(.secondary)
            }
        }
        .task { await model.refreshClaudeCodeLogin() }
    }
}
