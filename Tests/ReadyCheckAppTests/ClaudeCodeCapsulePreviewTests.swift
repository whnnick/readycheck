#if DEBUG
import AppKit
import SwiftUI
import XCTest
@testable import ReadyCheckApp
@testable import ReadyCheckCore

@MainActor
final class ClaudeCodeCapsulePreviewTests: XCTestCase {
    private let now = Date(timeIntervalSince1970: 1_800_000_000)

    func testSampleContractPreservesSeparateWindowStates() throws {
        let full = try sample()
        XCTAssertEqual(full.reading(.fiveHour, now: now).ratio, 0.765)
        XCTAssertEqual(full.reading(.sevenDay, now: now).ratio, 0.59)
        XCTAssertEqual(try sample(weeklyOnly: true).reading(.fiveHour, now: now), .missing)
        XCTAssertEqual(full.reading(.fiveHour, now: now.addingTimeInterval(15)), .expired)
        XCTAssertEqual(full.reading(.sevenDay, now: now.addingTimeInterval(301)), .stale)
        XCTAssertEqual(full.reading(.sevenDay, now: now.addingTimeInterval(-1)), .stale)
    }

    func testRendersQuotaStatesInBothLanguages() throws {
        _ = NSApplication.shared
        for chinese in [true, false] {
            for scenario in ClaudeCodePreviewScenario.allCases {
                let preview = ClaudeCodeCapsulePreview(codex: scenario.codex, claude: scenario.claude,
                    now: scenario.now, chinese: chinese, selected: .constant(.claude))
                try capture(preview, name: "\(scenario.rawValue)-\(chinese ? "zh-CN" : "en-US")",
                            scheme: chinese ? .dark : .light)
            }
        }
        let both = ClaudeCodePreviewScenario.both
        try capture(ClaudeCodeCapsulePreview(codex: both.codex, claude: both.claude, now: both.now,
                    chinese: true, selected: .constant(.codex)), name: "codex-zh-CN", scheme: .dark)
    }

    func testLocalSampleFollowsAtomicReplacementAndClearsUnavailableValues() throws {
        let directory = try temporaryDirectory()
        defer { try? FileManager.default.removeItem(at: directory) }
        let url = directory.appendingPathComponent("sample.json")
        XCTAssertNil(ClaudeCodeStatusLineSample.readLocalFile(at: url))

        try sampleData().write(to: url, options: .atomic)
        let both = try XCTUnwrap(ClaudeCodeStatusLineSample.readLocalFile(at: url))
        XCTAssertEqual(both.reading(.fiveHour, now: now).ratio, 0.765)
        XCTAssertEqual(both.reading(.sevenDay, now: now).ratio, 0.59)

        try sampleData(weeklyOnly: true).write(to: url, options: .atomic)
        let weekly = try XCTUnwrap(ClaudeCodeStatusLineSample.readLocalFile(at: url))
        XCTAssertEqual(weekly.reading(.fiveHour, now: now), .missing)
        XCTAssertEqual(weekly.reading(.sevenDay, now: now).ratio, 0.59)

        try Data("unavailable".utf8).write(to: url, options: .atomic)
        XCTAssertNil(ClaudeCodeStatusLineSample.readLocalFile(at: url))
        try FileManager.default.removeItem(at: url)
        XCTAssertNil(ClaudeCodeStatusLineSample.readLocalFile(at: url))
    }

    func testLocalSampleRejectsSymlinksAndOversizedFiles() throws {
        let directory = try temporaryDirectory()
        defer { try? FileManager.default.removeItem(at: directory) }
        let url = directory.appendingPathComponent("sample.json")
        try sampleData().write(to: url)
        let link = directory.appendingPathComponent("link.json")
        try FileManager.default.createSymbolicLink(at: link, withDestinationURL: url)
        XCTAssertNil(ClaudeCodeStatusLineSample.readLocalFile(at: link))
        XCTAssertNil(ClaudeCodeStatusLineSample.readLocalFile(at: directory))
        try Data(repeating: 0x20, count: 16_385).write(to: url)
        XCTAssertNil(ClaudeCodeStatusLineSample.readLocalFile(at: url))
    }

    private func temporaryDirectory() throws -> URL {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: url, withIntermediateDirectories: false)
        return url
    }

    private func sample(weeklyOnly: Bool = false) throws -> ClaudeCodeStatusLineSample {
        try ClaudeCodeStatusLineSample.decode(sampleData(weeklyOnly: weeklyOnly))
    }

    private func sampleData(weeklyOnly: Bool = false) -> Data {
        let timestamp = Int(now.timeIntervalSince1970)
        let fiveHour = weeklyOnly ? "" : """
            "five_hour": {"remaining_percent": 76.5, "resets_at": \(timestamp + 15)},
            """
        return Data("""
            {"sampled_at": \(timestamp), "windows": {
                \(fiveHour)
                "seven_day": {"remaining_percent": 59, "resets_at": \(timestamp + 86_400)}
            }}
            """.utf8)
    }

    private func capture(_ preview: ClaudeCodeCapsulePreview, name: String, scheme: ColorScheme) throws {
        let size = CGSize(width: 450, height: 432)
        let window = NSWindow(contentRect: CGRect(origin: .zero, size: size), styleMask: [.borderless],
                              backing: .buffered, defer: false)
        window.isReleasedWhenClosed = false
        window.appearance = NSAppearance(named: scheme == .dark ? .darkAqua : .aqua)
        defer { window.close() }
        let host = NSHostingView(rootView: preview.environment(\.colorScheme, scheme)
            .environment(\.locale, Locale(identifier: preview.chinese ? "zh_CN" : "en_US")))
        window.contentView = host
        host.frame = CGRect(origin: .zero, size: size)
        host.layoutSubtreeIfNeeded()
        RunLoop.main.run(until: Date().addingTimeInterval(0.15))
        XCTAssertLessThanOrEqual(host.fittingSize.width, size.width, name)
        XCTAssertLessThanOrEqual(host.fittingSize.height, size.height, name)

        guard let output = ProcessInfo.processInfo.environment["READYCHECK_UI_EVIDENCE_DIR"] else { return }
        let bitmap = try XCTUnwrap(host.bitmapImageRepForCachingDisplay(in: host.bounds))
        host.cacheDisplay(in: host.bounds, to: bitmap)
        try FileManager.default.createDirectory(atPath: output, withIntermediateDirectories: true)
        try XCTUnwrap(bitmap.representation(using: .png, properties: [:]))
            .write(to: URL(fileURLWithPath: output).appendingPathComponent("claude-capsule-\(name).png"))
    }
}
#endif
