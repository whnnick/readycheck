import XCTest
@testable import ReadyCheckApp
import ReadyCheckCore

final class CapsuleUsageTests: XCTestCase {
    func testUsageAndHourlyHistory() throws {
        XCTAssertEqual(CapsuleUsage.used(0.89), 11)
        XCTAssertEqual(CapsuleUsage.used(0.62), 38)
        XCTAssertNil(CapsuleUsage.used(nil))
        let now = Date()
        let samples = [0, 3700, 60, -10].map { age in
            QuotaHistorySample(providerID: "codex-oauth", recordedAt: now.addingTimeInterval(-Double(age)),
                values: [.init(windowID: "5h", labelKey: "", remainingRatio: age == 0 ? 0.89 : 0.94, resetAt: nil)])
        }
        let bins = QuotaMiniTrend.values(samples: samples, providerID: "codex-oauth", windowID: "5h", now: now)
        XCTAssertEqual(bins.count, 12)
        XCTAssertEqual(try XCTUnwrap(bins[11]), 0.05, accuracy: 0.0001)
        XCTAssertTrue(bins.dropLast().allSatisfy { $0 == nil })
    }
}
