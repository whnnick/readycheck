import Foundation

struct ClaudeStatusSession: Sendable {
    let id: UUID
    init(id: UUID = UUID()) { self.id = id }

    var directory: URL {
        URL.cachesDirectory.appendingPathComponent("com.readycheck.app/Claude-\(id.uuidString)")
    }
    var file: URL { directory.appendingPathComponent("usage.json") }
    var active: URL { directory.appendingPathComponent("active") }
    var isActive: Bool { FileManager.default.fileExists(atPath: active.path) }

    static func quote(_ value: String) -> String {
        "'" + value.replacingOccurrences(of: "'", with: "'\\''") + "'"
    }

    // The status-line invocation exits before creating an application or opening stores.
    static func handleCommand(_ arguments: [String]) -> Bool {
        guard arguments.count == 4, arguments[1] == "--claude-status-line",
              let id = UUID(uuidString: arguments[2]) else { return false }
        let input = FileHandle.standardInput.readDataToEndOfFile()
        ClaudeStatusSession(id: id).capture(input)
        if arguments[3] == "forward" { FileHandle.standardOutput.write(input) }
        return true
    }

    func capture(_ input: Data, now: TimeInterval = Date().timeIntervalSince1970) {
        guard isActive else { return }
        struct Limit: Decodable {
            let used_percentage: Double
            let resets_at: Int64
        }
        let object = try? JSONSerialization.jsonObject(with: input) as? [String: Any]
        let limits = object?["rate_limits"] as? [String: Any]
        var windows: [String: [String: Double]] = [:]
        for period in ClaudeCodeStatusLineSample.Period.allCases {
            guard let item = limits?[period.rawValue] as? [String: Any],
                  let data = try? JSONSerialization.data(withJSONObject: item),
                  let limit = try? JSONDecoder().decode(Limit.self, from: data),
                  (0...100).contains(limit.used_percentage), Double(limit.resets_at) > now else { continue }
            windows[period.rawValue] = ["remaining_percent": 100 - limit.used_percentage,
                                        "resets_at": Double(limit.resets_at)]
        }
        let sample: [String: Any] = ["sampled_at": now, "windows": windows]
        if let data = try? JSONSerialization.data(withJSONObject: sample), isActive {
            try? data.write(to: file, options: .atomic)
        }
    }

    func prepare(original: [String: Any], helper: URL) throws -> URL {
        var line = original
        var command = "\(Self.quote(helper.path)) --claude-status-line \(id.uuidString)"
        if original.isEmpty {
            command += " quiet"
        } else {
            guard original["type"] as? String == "command", let previous = original["command"] as? String,
                  !previous.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
                throw CocoaError(.fileReadCorruptFile)
            }
            command += " forward | /bin/sh -c \(Self.quote(previous))"
        }
        line["type"] = "command"
        line["command"] = command
        let end = "/bin/rm -f \(Self.quote(active.path))"
        let hook = ["type": "command", "command": end]
        let config: [String: Any] = ["statusLine": line, "hooks": ["SessionEnd": [["hooks": [hook]]]]]
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true,
                                                attributes: [.posixPermissions: 0o700])
        let settings = directory.appendingPathComponent("settings.json")
        try JSONSerialization.data(withJSONObject: config).write(to: settings, options: .atomic)
        try Data().write(to: active)
        return settings
    }

    func launcher(executable: URL, folder: URL, helper: URL,
                  environment: [String: String] = ProcessInfo.processInfo.environment) throws -> URL {
        let config = environment["CLAUDE_CONFIG_DIR"].map { URL(fileURLWithPath: $0) }
            ?? FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(".claude")
        let user = config.appendingPathComponent("settings.json")
        var original: [String: Any] = [:]
        if FileManager.default.fileExists(atPath: user.path) {
            guard let settings = try JSONSerialization.jsonObject(with: Data(contentsOf: user)) as? [String: Any],
                  let line = (settings["statusLine"] ?? [:]) as? [String: Any] else {
                throw CocoaError(.fileReadCorruptFile)
            }
            original = line
        }
        let settings = try prepare(original: original, helper: helper)
        let configEnvironment = environment["CLAUDE_CONFIG_DIR"] == nil
            ? "unset CLAUDE_CONFIG_DIR"
            : "export CLAUDE_CONFIG_DIR=\(Self.quote(config.path))"
        let script = """
        #!/bin/sh
        marker=\(Self.quote(active.path))
        trap '/bin/rm -f "$marker"' EXIT
        cd \(Self.quote(folder.path)) || exit 1
        \(configEnvironment)
        \(Self.quote(executable.path)) --settings \(Self.quote(settings.path))
        """
        let path = directory.appendingPathComponent("Claude Code.command")
        try script.write(to: path, atomically: true, encoding: .utf8)
        try FileManager.default.setAttributes([.posixPermissions: 0o700], ofItemAtPath: path.path)
        return path
    }

    func stop() {
        try? FileManager.default.removeItem(at: directory)
    }
}
