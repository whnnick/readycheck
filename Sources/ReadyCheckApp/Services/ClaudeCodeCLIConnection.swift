import AppKit
import Observation

enum ClaudeCodeCLIStatus: Equatable {
    case signedOut, subscriptionLogin, otherLogin, unavailable

    static func decode(_ data: Data) -> Self {
        struct Response: Decodable {
            let loggedIn: Bool
            let authMethod: String?
        }
        guard let result = try? JSONDecoder().decode(Response.self, from: data) else { return .unavailable }
        guard result.loggedIn else { return .signedOut }
        return result.authMethod == "claude.ai" ? .subscriptionLogin : .otherLogin
    }
}

enum ClaudeCodeCLI {
    static func executable(environment: [String: String] = ProcessInfo.processInfo.environment,
                           home: URL = FileManager.default.homeDirectoryForCurrentUser) -> URL? {
        let paths = [
            environment["READYCHECK_CLAUDE_CLI"],
            home.appendingPathComponent(".local/bin/claude").path,
            "/opt/homebrew/bin/claude", "/usr/local/bin/claude"
        ].compactMap { $0 } + (environment["PATH"] ?? "").split(separator: ":").map { $0 + "/claude" }
        return paths.compactMap { path in
            path.hasPrefix("/") && FileManager.default.isExecutableFile(atPath: path)
                ? URL(fileURLWithPath: path).standardizedFileURL : nil
        }.first
    }

    struct Login: Sendable {
        let status: ClaudeCodeCLIStatus
        let account: String?
        static let unavailable = Login(status: .unavailable, account: nil)
    }

    static func readStatus(_ executable: URL) -> Login {
        let process = Process()
        let output = Pipe()
        process.executableURL = executable
        process.arguments = ["auth", "status"]
        process.standardOutput = output
        process.standardError = FileHandle.nullDevice
        process.standardInput = FileHandle.nullDevice
        process.currentDirectoryURL = FileManager.default.temporaryDirectory
        do { try process.run() } catch { return .unavailable }

        let deadline = Date().addingTimeInterval(5)
        while process.isRunning && Date() < deadline { Thread.sleep(forTimeInterval: 0.05) }
        if process.isRunning {
            process.terminate()
            return .unavailable
        }
        guard let data = try? output.fileHandleForReading.read(upToCount: 16_385), data.count <= 16_384 else {
            return .unavailable
        }
        let status = ClaudeCodeCLIStatus.decode(data)
        guard process.terminationStatus == 0 || status == .signedOut else { return .unavailable }
        let fields = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
        let identifier = fields?["accountUuid"] as? String ?? fields?["email"] as? String
        let organization = fields?["orgId"] as? String ?? ""
        guard status == .subscriptionLogin, let identifier, !identifier.isEmpty else {
            return Login(status: status, account: nil)
        }
        return Login(status: status, account: identifier + "/" + organization)
    }

    static func loginScript(executable: URL) -> String {
        let quoted = "'" + executable.path.replacingOccurrences(of: "'", with: "'\\''") + "'"
        return "#!/bin/sh\nexec \(quoted) auth login --claudeai\n"
    }
}

@MainActor @Observable
final class ClaudeCodeCLIConnection {
    private var chosenExecutable: URL?
    private(set) var status: ClaudeCodeCLIStatus?
    private(set) var account: String?
    private(set) var isChecking = false
    private(set) var didOpenLogin = false
    private(set) var loginOpenFailed = false
    private var statusRequest = UUID()
    private var lastCheck: Date?

    init(executable: URL? = nil) {
        chosenExecutable = executable
    }

    var executable: URL? { chosenExecutable ?? ClaudeCodeCLI.executable() }

    func refresh(force: Bool = true) async -> Bool {
        guard !isChecking else { return false }
        if !force, let lastCheck, Date().timeIntervalSince(lastCheck) < 60 { return false }
        lastCheck = Date()
        guard let executable else {
            status = .unavailable
            account = nil
            return true
        }
        let request = UUID()
        statusRequest = request
        isChecking = true
        let result = await Task.detached { ClaudeCodeCLI.readStatus(executable) }.value
        guard statusRequest == request else { return false }
        status = result.status
        account = result.account
        isChecking = false
        return true
    }

    func chooseExecutable(onChange: @escaping @MainActor () -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = false
        panel.begin { [weak self] result in
            guard result == .OK, let url = panel.url,
                  FileManager.default.isExecutableFile(atPath: url.path), let self else { return }
            self.chosenExecutable = url
            self.statusRequest = UUID()
            self.isChecking = false
            self.status = nil
            self.account = nil
            self.didOpenLogin = false
            self.loginOpenFailed = false
            onChange()
        }
    }

    func openLogin() {
        guard let executable, let terminal = NSWorkspace.shared.urlForApplication(withBundleIdentifier: "com.apple.Terminal") else {
            loginOpenFailed = true
            return
        }
        do {
            let directory = FileManager.default.temporaryDirectory.appendingPathComponent("ReadyCheck-Claude-\(UUID())")
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: false,
                attributes: [.posixPermissions: 0o700])
            let launcher = directory.appendingPathComponent("Claude Code Login.command")
            try ClaudeCodeCLI.loginScript(executable: executable).write(to: launcher, atomically: true, encoding: .utf8)
            try FileManager.default.setAttributes([.posixPermissions: 0o700], ofItemAtPath: launcher.path)
            NSWorkspace.shared.open([launcher], withApplicationAt: terminal, configuration: .init()) { [weak self] _, error in
                let opened = error == nil
                Task { @MainActor [weak self] in
                    self?.didOpenLogin = opened
                    self?.loginOpenFailed = !opened
                }
            }
        } catch {
            loginOpenFailed = true
        }
    }

    func statusLabel(chinese: Bool) -> String {
        if executable == nil { return chinese ? "未找到 Claude Code CLI" : "Claude Code CLI not found" }
        if isChecking { return chinese ? "正在检查登录状态…" : "Checking login…" }
        switch status {
        case .subscriptionLogin: return chinese ? "Claude Code 已登录" : "Claude Code signed in"
        case .otherLogin: return chinese ? "需要通过 Claude 订阅登录" : "Sign in with a Claude subscription"
        case .unavailable: return chinese ? "无法读取 Claude Code 登录状态" : "Could not read Claude Code login status"
        case .signedOut, nil: return chinese ? "Claude Code 未登录" : "Claude Code is signed out"
        }
    }
}
