import ReadyCheckCore
import SwiftUI

struct ClaudeCodeSampleDetails: View {
    let sample: ClaudeCodeStatusLineSample?
    let now: Date
    let chinese: Bool
    let tint: Color
    var showsSampleContext = true
    @Environment(\.locale) private var locale

    var body: some View {
        ForEach(ClaudeCodeStatusLineSample.Period.allCases, id: \.self) { period in
            detailRow(period, reading: sample?.reading(period, now: now) ?? .missing)
        }
        if showsSampleContext, let sample {
            Text((chinese ? "上次采样 " : "Last sample ") + Date(timeIntervalSince1970: sample.sampledAt)
                .formatted(Date.FormatStyle(date: .omitted, time: .shortened, locale: locale)))
                .font(.callout).foregroundStyle(.secondary)
        }
    }

    private func detailRow(_ period: ClaudeCodeStatusLineSample.Period, reading: ClaudeCodeStatusLineSample.Reading) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline) {
                Text(period == .fiveHour ? (chinese ? "5 小时" : "5 hours") : (chinese ? "7 天" : "7 days"))
                    .font(.callout)
                Spacer()
                Text(QuotaFormatters.percentageText(for: reading.ratio))
                    .font(.system(size: 27, weight: .semibold, design: .rounded)).monospacedDigit()
            }
            GeometryReader { geometry in
                Capsule().fill(.white.opacity(0.1)).overlay(alignment: .leading) {
                    Capsule()
                        .fill(AggregateServiceMark.ringColor(reading.ratio, normal: tint))
                        .frame(width: geometry.size.width * (reading.ratio ?? 0))
                }
            }
            .frame(height: 4)
            .accessibilityHidden(true)
            Text(statusText(reading)).font(.callout).foregroundStyle(.secondary)
        }
        .accessibilityElement(children: .combine)
    }

    private func statusText(_ reading: ClaudeCodeStatusLineSample.Reading) -> String {
        switch reading {
        case let .current(_, resetsAt):
            (chinese ? "重置 " : "Resets ") + resetsAt.formatted(Date.FormatStyle(date: .abbreviated, time: .shortened, locale: locale))
        case .missing: chinese ? "此周期暂无读数" : "No reading for this window"
        case .expired: chinese ? "重置时间已到，等待新读数" : "Reset due. Waiting for a new reading"
        case .stale: chinese ? "上次读数已过期" : "Last reading is stale"
        }
    }
}
