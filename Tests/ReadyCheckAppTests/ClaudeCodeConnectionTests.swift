#if DEBUG
import Foundation
import ReadyCheckCore
import XCTest
@testable import ReadyCheckApp

@MainActor
final class ClaudeCodeConnectionTests: XCTestCase {
    func testCapsuleConnectionActionOpensClaudeUnderSettings() {
        let model = ReadyCheckAppModel(credentialStore: InMemoryCredentialStore(),
            quotaNotificationService: QuotaNotificationService(client: ClaritySilentNotifications(), verificationDelays: []))
        model.mainWindowPage = .overview
        var opened = false
        model.openMainWindow = { opened = true }
        model.openClaudeCodeConnectionSettings()
        XCTAssertTrue(opened)
        XCTAssertEqual(model.mainWindowPage, .settings)
        XCTAssertEqual(model.mainSettingsSection, .connection)
        XCTAssertTrue(model.claudeCodeConnectionSelected)
        XCTAssertTrue(model.settingsHasReturn)

        model.openServiceSettings(.deepSeek, section: .connection)
        XCTAssertFalse(model.claudeCodeConnectionSelected)
        XCTAssertEqual(model.serviceSettingsTarget, .deepSeek)
    }

    func testStatusOnlyRecognizesAClaudeAccountAndDoesNotRequireAccountFields() {
        let fixtures: [(String, ClaudeCodeCLIStatus)] = [
            (#"{"loggedIn":true,"authMethod":"claude.ai"}"#, .subscriptionLogin),
            (#"{"loggedIn":true,"authMethod":"api_key"}"#, .otherLogin),
            (#"{"loggedIn":false,"authMethod":"none"}"#, .signedOut),
            ("unexpected response", .unavailable)
        ]
        for (json, state) in fixtures {
            XCTAssertEqual(ClaudeCodeCLIStatus.decode(Data(json.utf8)), state)
        }
    }

    func testCaptureOnlyStoresValidQuotaFieldsAndPreservesStatusLine() throws {
        let session = ClaudeStatusSession()
        defer { session.stop() }
        let settings = try session.prepare(original: ["type": "command", "command": "cat", "padding": 2],
                                           helper: URL(fileURLWithPath: "/bin/echo"))
        let config = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: settings)) as? [String: Any])
        let line = try XCTUnwrap(config["statusLine"] as? [String: Any])
        XCTAssertEqual(line["padding"] as? Int, 2)
        XCTAssertTrue((line["command"] as? String)?.contains("cat") == true)
        let data = Data(#"{"session_id":"private","rate_limits":{"five_hour":{"used_percentage":32.5,"resets_at":6000},"seven_day":{"used_percentage":true,"resets_at":9000}}}"#.utf8)
        session.capture(data, now: 5000)
        let sample = try XCTUnwrap(ClaudeCodeStatusLineSample.readLocalFile(at: session.file))
        XCTAssertEqual(sample.windows.count, 1)
        XCTAssertEqual(sample.windows["five_hour"]?.remainingPercent, 67.5)
        XCTAssertFalse(try String(contentsOf: session.file, encoding: .utf8).contains("private"))
        session.stop()
        session.capture(data, now: 5001)
        XCTAssertFalse(FileManager.default.fileExists(atPath: session.file.path))
    }

    func testSessionLauncherUsesSelectedDirectoryAndEndsAfterCLIExits() throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("Claude's \(UUID())")
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: false)
        defer { try? FileManager.default.removeItem(at: folder) }
        let cli = folder.appendingPathComponent("mock cli")
        let script = """
        #!/bin/sh
        test "$1" = "--settings" && test -r "$2" && touch ran-here
        """
        try script.write(to: cli, atomically: true, encoding: .utf8)
        try FileManager.default.setAttributes([.posixPermissions: 0o700], ofItemAtPath: cli.path)
        let session = ClaudeStatusSession()
        defer { session.stop() }
        let task = Process()
        task.executableURL = try session.launcher(executable: cli, folder: folder, helper: cli,
                                                  environment: ["CLAUDE_CONFIG_DIR": folder.path])
        XCTAssertTrue(session.isActive)
        try task.run()
        task.waitUntilExit()
        XCTAssertEqual(task.terminationStatus, 0)
        XCTAssertTrue(FileManager.default.fileExists(atPath: folder.appendingPathComponent("ran-here").path))
        XCTAssertFalse(session.isActive)
    }

    func testLoginLauncherPassesExactArgumentsEvenWithQuotesInTheExecutablePath() throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: false)
        defer { try? FileManager.default.removeItem(at: directory) }
        let executable = directory.appendingPathComponent("Claude's CLI")
        let fixture = """
            #!/bin/sh
            if [ "$1" = auth ] && [ "$2" = status ]; then
                printf '%s' '{"loggedIn":false,"authMethod":"none"}'
                exit 1
            fi
            printf '%s\\n' "$@"
            """
        try fixture.write(to: executable, atomically: true, encoding: .utf8)
        try FileManager.default.setAttributes([.posixPermissions: 0o700], ofItemAtPath: executable.path)
        XCTAssertEqual(ClaudeCodeCLI.readStatus(executable).status, .signedOut)

        let login = Process()
        let output = Pipe()
        login.executableURL = URL(fileURLWithPath: "/bin/sh")
        login.arguments = ["-c", ClaudeCodeCLI.loginScript(executable: executable)]
        login.standardOutput = output
        try login.run()
        login.waitUntilExit()
        XCTAssertEqual(login.terminationStatus, 0)
        XCTAssertEqual(String(decoding: output.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self),
                       "auth\nlogin\n--claudeai\n")
    }
}
#endif
