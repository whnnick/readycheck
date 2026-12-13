import AppKit
import Observation
import SwiftUI

@MainActor @Observable
final class ClaudeCodeCapsuleSource {
    private(set) var session: ClaudeStatusSession?
    private(set) var sample: ClaudeCodeStatusLineSample?
    private(set) var launchFailed = false
    private var boundAccount: String?
    @ObservationIgnored private var reader: Task<Void, Never>?

    deinit { reader?.cancel() }

    func start(model: ReadyCheckAppModel) {
        let panel = NSOpenPanel()
        panel.canChooseFiles = false
        panel.canChooseDirectories = true
        panel.allowsMultipleSelection = false
        panel.prompt = model.language == .zhCN ? "启动 Claude Code" : "Start Claude Code"
        panel.begin { [weak self, weak model] result in
            guard result == .OK, let folder = panel.url, let self, let model, self.session == nil,
                  let account = model.claudeCodeCLIConnection.account,
                  let executable = model.claudeCodeCLIConnection.executable,
                  let helper = Bundle.main.executableURL,
                  let terminal = NSWorkspace.shared.urlForApplication(withBundleIdentifier: "com.apple.Terminal") else { return }
            let session = ClaudeStatusSession()
            do {
                let launcher = try session.launcher(executable: executable, folder: folder, helper: helper)
                self.bind(session, account: account)
                NSWorkspace.shared.open([launcher], withApplicationAt: terminal, configuration: .init()) { [weak self] _, error in
                    guard error != nil else { return }
                    Task { @MainActor in
                        guard let self, self.session?.id == session.id else { return }
                        self.stop()
                        self.launchFailed = true
                    }
                }
                self.reader = Task { [weak self, weak model = model] in
                    while !Task.isCancelled {
                        guard session.isActive else { self?.stop(); return }
                        if self?.sample == nil, FileManager.default.fileExists(atPath: session.file.path) {
                            await model?.refreshClaudeCodeLogin()
                        }
                        do { try await Task.sleep(for: .seconds(1)) } catch { return }
                    }
                }
            } catch {
                session.stop()
                self.launchFailed = true
            }
        }
    }

    func bind(_ session: ClaudeStatusSession, account: String) {
        stop()
        self.session = session
        boundAccount = account
        launchFailed = false
    }

    func refresh(account: String?) {
        guard let session else { return }
        guard session.isActive, boundAccount == account else { stop(); return }
        sample = ClaudeCodeStatusLineSample.readLocalFile(at: session.file)
    }

    func stop() {
        reader?.cancel()
        reader = nil
        session?.stop()
        session = nil
        boundAccount = nil
        sample = nil
    }

    func statusLabel(chinese: Bool) -> String {
        if session == nil { return chinese ? "已登录 · 等待启动会话" : "Signed in · Start a session" }
        if sample?.windows.isEmpty != false { return chinese ? "等待 Claude Code 返回额度" : "Waiting for Claude Code usage" }
        return chinese ? "Claude Code 会话额度" : "Claude Code session usage"
    }
}

struct ClaudeCodeCapsuleSourceView: View {
    let source: ClaudeCodeCapsuleSource
    let now: Date
    let chinese: Bool
    let openConnection: () -> Void

    var body: some View {
        Text(source.statusLabel(chinese: chinese))
            .font(.callout.weight(.semibold))
            .accessibilityIdentifier("claudeCode.source.status")
        if let sample = source.sample {
            ClaudeCodeSampleDetails(sample: sample, now: now, chinese: chinese, tint: .purple)
                .environment(\.locale, Locale(identifier: chinese ? "zh_CN" : "en_US"))
        }
        Button(chinese ? "连接设置" : "Connection settings", action: openConnection)
            .accessibilityIdentifier("claudeCode.source.connectionSettings")
    }
}
