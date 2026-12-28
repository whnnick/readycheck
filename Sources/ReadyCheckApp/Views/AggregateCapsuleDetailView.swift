import Observation
import ReadyCheckCore
import SwiftUI

@MainActor @Observable
final class AggregateCapsuleDetailState {
    var service: AggregateCapsuleService
    var isPinned: Bool

    init(service: AggregateCapsuleService = .codex, isPinned: Bool = false) {
        self.service = service
        self.isPinned = isPinned
    }
}

enum CapsuleUsage {
    static func used(_ remaining: Double?) -> Int? {
        guard let remaining, (0...1).contains(remaining) else { return nil }
        return 100 - Int((remaining * 100).rounded())
    }
}

struct AggregateCapsuleDetailView: View {
    let model: ReadyCheckAppModel
    let state: AggregateCapsuleDetailState
    let onTogglePin: () -> Void
    let onHover: (Bool) -> Void
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var now = Date()
    private var service: AggregateCapsuleService { state.service }

    var body: some View {
        VStack(spacing: 12) {
            if let target = service.settingsTarget {
                WidgetDetailHeader(model: model, now: now, isPinned: state.isPinned, onTogglePin: onTogglePin, service: target)
            } else {
                HStack {
                    Label(service.title, systemImage: service == .tripo ? "cube.fill" : "terminal.fill")
                        .font(.headline).accessibilityAddTraits(.isHeader)
                    Spacer()
                    Button(action: onTogglePin) {
                        Label(model.localization.text(state.isPinned ? "widget.pinStateOn" : "widget.pinStateOff"),
                              systemImage: state.isPinned ? "pin.fill" : "pin")
                    }
                    .accessibilityLabel(model.localization.text(state.isPinned ? "widget.unpinDetails" : "widget.pinDetails"))
                }
            }
            if model.isAggregateFixture, service.settingsTarget != nil {
                Text(model.language == .zhCN ? "样例数据" : "Sample data")
                    .font(.callout).foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            Divider().overlay(.white.opacity(0.08))
            ZStack {
                ScrollView(.vertical) {
                    VStack(alignment: .leading, spacing: 16) {
                        switch service {
                        case .codex: codexDetails
                        case .tripo:
                            TripoControls(connection:model.tripo,chinese:model.language == .zhCN)
                        case .claudeCode:
                            if model.isAggregateFixture {
                                Text(model.language == .zhCN ? "样例数据" : "Sample data")
                                    .font(.callout).foregroundStyle(.secondary)
                                ClaudeCodeSampleDetails(sample: model.visibleClaudeCodeSample, now: now,
                                    chinese: model.language == .zhCN, tint: .purple)
                            } else {
                                ClaudeCodeCapsuleSourceView(source: model.claudeCodeCapsuleSource,
                                    now: now, chinese: model.language == .zhCN,
                                    openConnection: model.openClaudeCodeConnectionSettings)
                            }
                        case .muse: MuseUsageView(connection: model.muse, language: model.language, now: now,
                            progressColor: AggregateServiceMark.ringColor(model.muse.remainingRatio(now: now), normal: AggregateServiceMark.tint(.muse)))
                        case .deepSeek:
                            let details = BalanceDetailsView(model: model, now: now, openMainWindow: {})
                            let readings = DeepSeekDisplay.readings(connection: model.deepSeek, now: now)
                            if readings.isEmpty {
                                Text(model.language == .zhCN ? "暂无余额，请在连接设置中重试。" : "No balance. Retry in connection settings.")
                                    .font(.callout).foregroundStyle(.secondary)
                            }
                            ForEach(readings) { details.currencySummary($0) }
                        }
                    }.frame(maxWidth: .infinity, alignment: .leading)
                }.scrollIndicators(.hidden)
                .id(service)
                .transition(.asymmetric(insertion: .opacity.combined(with: .offset(y: 4)), removal: .opacity))
            }
            .animation(reduceMotion ? nil : .easeInOut(duration: 0.20), value: service)
            if !model.isAggregateFixture, let target = service.settingsTarget {
                WidgetDetailFooter(model: model, openMainWindow: {
                    model.selectedService = target
                    model.mainWindowPage = .overview
                    model.openMainWindowFromWidget()
                }, service: target)
            }
        }
        .padding(16).foregroundStyle(.white).environment(\.colorScheme, .dark)
        .background(AggregateCapsuleSurface())
        .clipShape(RoundedRectangle(cornerRadius: 24))
        .contentShape(RoundedRectangle(cornerRadius: 24))
        .onHover(perform: onHover)
        .task { while !Task.isCancelled { now = Date(); try? await Task.sleep(for: .seconds(1)) } }
        .onChange(of: model.muse.observedAt) { _, _ in now = Date() }
    }

    @ViewBuilder private var codexDetails: some View {
        let snapshot = model.snapshots.first { $0.providerId == "codex-oauth" }
        if let snapshot {
            ForEach(snapshot.windows.filter(QuotaWindowPresentation.shouldShow)) { window in
                let ratio = NotchStatusView.ratio(for: window, snapshot: snapshot, now: now)
                VStack(alignment: .leading, spacing: 7) {
                    HStack(alignment: .firstTextBaseline) {
                        Text(QuotaWindowDisplay.title(for: window, localization: model.localization)).font(.callout).foregroundStyle(.secondary)
                        Spacer()
                        if let used = CapsuleUsage.used(ratio) {
                            Text((model.language == .zhCN ? "已用 " : "Used ") + String(used) + "%")
                                .font(.caption).foregroundStyle(.secondary)
                        }
                        Text(QuotaFormatters.percentageText(for: ratio)).font(.system(size: 27, weight: .semibold, design: .rounded)).monospacedDigit()
                    }
                    GeometryReader { proxy in
                        Capsule().fill(.white.opacity(0.1)).overlay(alignment: .leading) {
                            Capsule().fill(AggregateServiceMark.ringColor(ratio, normal: .cyan)).frame(width: proxy.size.width * (ratio ?? 0))
                        }
                    }.frame(height: 4)
                    if let reset = window.resetAt {
                        Text((model.language == .zhCN ? "重置：" : "Resets: ") + reset.formatted(date: .abbreviated, time: .shortened))
                            .font(.caption).foregroundStyle(.secondary)
                    }
                }
            }
            if let window = model.capsulePeriod.resolve(in: snapshot.windows.filter(QuotaWindowPresentation.shouldShow)),
               NotchStatusView.ratio(for: window, snapshot: snapshot, now: now) != nil {
                let values = QuotaMiniTrend.values(samples: model.quotaHistorySamples, providerID: snapshot.providerId,
                                                   windowID: window.id, now: now)
                VStack(alignment: .leading, spacing: 4) {
                    Text(String(format: model.localization.text("orbital.recentConsumption"),
                                QuotaWindowDisplay.title(for: window, localization: model.localization)))
                        .font(.caption)
                    Text(model.localization.text("orbital.trendCaption")).font(.caption2).foregroundStyle(.secondary)
                    if values.contains(where: { $0 != nil }) {
                        QuotaMiniTrendChart(values: values).frame(height: 26)
                            .accessibilityLabel(model.localization.text("orbital.trendHelp"))
                    } else {
                        Text(model.localization.text("orbital.collecting")).font(.caption2).foregroundStyle(.secondary)
                    }
                }
            }
        } else {
            Text(model.language == .zhCN ? "Codex 尚无额度读数，请在连接设置中重试。" : "No Codex reading. Retry in connection settings.")
                .font(.callout).foregroundStyle(.secondary)
        }
    }
}
