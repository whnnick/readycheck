#if DEBUG
import AppKit
import Observation
import ReadyCheckCore
import SwiftUI
import UniformTypeIdentifiers

@MainActor
struct ClaudeCodeCapsulePreview: View {
    enum Service: String, CaseIterable { case codex = "Codex", claude = "Claude Code" }

    let codex: ClaudeCodeStatusLineSample
    let claude: ClaudeCodeStatusLineSample?
    let now: Date
    let chinese: Bool
    @Binding var selected: Service
    @Environment(\.locale) private var locale

    private var sample: ClaudeCodeStatusLineSample? { selected == .codex ? codex : claude }
    private var railSize: CGSize { AggregateCapsulePlacement.size(serviceCount: Service.allCases.count) }
    private var detailSize: CGSize { AggregateCapsulePlacement.detailSize }

    var body: some View {
        HStack(spacing: AggregateCapsulePlacement.gap) {
            VStack(spacing: AggregateCapsulePlacement.rowSpacing) {
                ForEach(Service.allCases, id: \.self) { service in railButton(service) }
            }
            .glassCapsuleSelection(selected, axis: .vertical, kind: .insetSelection)
            .frame(width: railSize.width, height: railSize.height)
            .background { GlassCapsuleSurface(kind: .rail) }
            .clipShape(Capsule())

            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 5) {
                    Text(selected.rawValue).font(.title2.weight(.semibold)).accessibilityAddTraits(.isHeader)
                    Text(chinese ? "样例数据" : "Sample data").font(.callout).foregroundStyle(.secondary)
                }
                Divider()
                ClaudeCodeSampleDetails(sample: sample, now: now, chinese: chinese,
                    tint: selected == .codex ? .cyan : .purple, showsSampleContext: false)
                Spacer()
                Divider()
                Group {
                    if let sample {
                        Text((chinese ? "上次采样 " : "Last sample ") +
                             Date(timeIntervalSince1970: sample.sampledAt)
                                .formatted(Date.FormatStyle(date: .omitted, time: .shortened, locale: locale)))
                    } else {
                        Text(chinese ? "没有可用的采样记录" : "No usable sample")
                    }
                }
                .font(.callout).foregroundStyle(.secondary)
            }
            .padding(16)
            .frame(width: detailSize.width, height: detailSize.height, alignment: .topLeading)
            .foregroundStyle(.white).environment(\.colorScheme, .dark)
            .background { AggregateCapsuleSurface() }
            .clipShape(RoundedRectangle(cornerRadius: 24))
        }
        .padding(16)
        .background(Color(nsColor: .windowBackgroundColor))
    }

    private func railButton(_ service: Service) -> some View {
        let source = service == .codex ? codex : claude
        let fiveHour = source?.reading(.fiveHour, now: now).ratio
        let sevenDay = source?.reading(.sevenDay, now: now).ratio
        let value = QuotaFormatters.percentageText(for: fiveHour ?? sevenDay)
        let label = fiveHour != nil ? "5h" : sevenDay != nil ? "7d" : (chinese ? "暂无" : "No data")
        return Button { selected = service } label: {
            VStack(spacing: 0) {
                if service == .codex {
                    AggregateServiceMark(service: .codex, rings: [fiveHour, sevenDay], compact: true)
                        .frame(width: 28, height: 28)
                } else {
                    Image(systemName: "terminal.fill").font(.system(size: 16, weight: .medium))
                        .frame(width: 28, height: 28).accessibilityHidden(true)
                }
                Text(value).font(.system(size: 16, weight: .semibold, design: .rounded)).monospacedDigit()
                    .lineLimit(1).minimumScaleFactor(0.62)
                Text(label).font(.system(size: 9, weight: .semibold, design: .monospaced))
                    .foregroundStyle(.secondary)
            }
            .frame(width: 44, height: AggregateCapsulePlacement.rowHeight)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .glassCapsuleItem(service)
        .accessibilityIdentifier(service == .codex ? "preview.service.codex" : "preview.service.claude")
        .accessibilityLabel("\(service.rawValue), \(label), \(value)")
        .accessibilityAddTraits(selected == service ? .isSelected : [])
    }

}

enum ClaudeCodePreviewScenario: String, CaseIterable {
    case both, weekly, expired

    private static let referenceDate: TimeInterval = 1_800_000_000

    var now: Date {
        Date(timeIntervalSince1970: Self.referenceDate + (self == .expired ? 301 : 0))
    }

    var codex: ClaudeCodeStatusLineSample { codex(at: now) }

    func codex(at date: Date) -> ClaudeCodeStatusLineSample {
        let timestamp = date.timeIntervalSince1970
        return ClaudeCodeStatusLineSample(sampledAt: timestamp, windows: [
            "five_hour": .init(remainingPercent: 82, resetsAt: timestamp + 1_800),
            "seven_day": .init(remainingPercent: 64, resetsAt: timestamp + 86_400)
        ])
    }

    var claude: ClaudeCodeStatusLineSample {
        let timestamp = Self.referenceDate
        var windows = ["seven_day": ClaudeCodeStatusLineSample.Window(remainingPercent: 59, resetsAt: timestamp + 86_400)]
        if self != .weekly {
            let interval: TimeInterval = self == .expired ? 15 : 18_000
            windows["five_hour"] = .init(remainingPercent: 76.5, resetsAt: timestamp + interval)
        }
        return ClaudeCodeStatusLineSample(sampledAt: timestamp, windows: windows)
    }

    func title(chinese: Bool) -> String {
        switch self {
        case .both: chinese ? "双窗口" : "Both windows"
        case .weekly: chinese ? "仅 7 天" : "7 days only"
        case .expired: chinese ? "已过期" : "Expired"
        }
    }
}

private struct ClaudeCodePreviewControls: View {
    @State private var selected: ClaudeCodeCapsulePreview.Service = .claude
    @State private var scenario: ClaudeCodePreviewScenario = .both
    @State private var chinese = Locale.preferredLanguages.first?.hasPrefix("zh") == true
    @State private var sampleFile: URL?
    @State private var localSample: ClaudeCodeStatusLineSample?
    @State private var readTime = Date()
    @State private var nativeCapsule = ClaudeCodeNativeCapsulePreview()

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 12) {
                if sampleFile == nil {
                    Picker(chinese ? "样例状态" : "State", selection: $scenario) {
                        ForEach(ClaudeCodePreviewScenario.allCases, id: \.self) { option in
                            Text(option.title(chinese: chinese)).tag(option)
                        }
                    }
                    .pickerStyle(.segmented)
                    .accessibilityIdentifier("preview.scenario")
                } else {
                    Text(localSample == nil
                        ? (chinese ? "样例文件暂不可用，等待更新" : "Sample unavailable. Waiting for update.")
                        : (chinese ? "正在读取本地样例文件" : "Reading local sample file"))
                        .font(.callout)
                    Spacer()
                }

                Picker(chinese ? "语言" : "Language", selection: $chinese) {
                    Text("简体中文").tag(true)
                    Text("English").tag(false)
                }
                .labelsHidden()
                .fixedSize()
                .accessibilityIdentifier("preview.language")
            }
            .padding([.top, .horizontal], 16)

            HStack {
                Button(sampleFile == nil
                    ? (chinese ? "打开样例文件…" : "Open sample file…")
                    : (chinese ? "更换样例文件…" : "Change sample file…"),
                    action: chooseSampleFile)
                    .accessibilityIdentifier("preview.sample.open")
                if sampleFile != nil {
                    Button(chinese ? "返回内置样例" : "Back to built-in samples") {
                        sampleFile = nil
                        localSample = nil
                        updateNativeCapsule()
                    }
                    .accessibilityIdentifier("preview.sample.reset")
                }
                Spacer()
                Button(nativeCapsule.isVisible
                    ? (chinese ? "关闭桌面胶囊" : "Close desktop capsule")
                    : (chinese ? "打开桌面胶囊" : "Open desktop capsule")) {
                    if nativeCapsule.isVisible { nativeCapsule.close() }
                    else { nativeCapsule.show(sample: nativeSample, chinese: chinese) }
                }
                .accessibilityIdentifier("preview.desktop-capsule")
            }
            .padding(.top, 10)
            .padding(.horizontal, 16)

            ClaudeCodeCapsulePreview(
                codex: sampleFile == nil ? scenario.codex : scenario.codex(at: readTime),
                claude: sampleFile == nil ? scenario.claude : localSample,
                now: sampleFile == nil ? scenario.now : readTime, chinese: chinese, selected: $selected)
                .environment(\.locale, Locale(identifier: chinese ? "zh_CN" : "en_US"))
        }
        .background(Color(nsColor: .windowBackgroundColor))
        .task(id: sampleFile) { await watchSampleFile() }
        .onChange(of: scenario) { _, _ in updateNativeCapsule() }
        .onChange(of: chinese) { _, _ in updateNativeCapsule() }
        .onDisappear { nativeCapsule.close() }
    }

    private var nativeSample: ClaudeCodeStatusLineSample? {
        guard sampleFile == nil else { return localSample }
        return scenario.claude.shifted(by: Date().timeIntervalSince(scenario.now))
    }

    private func updateNativeCapsule() {
        guard nativeCapsule.isVisible else { return }
        nativeCapsule.update(sample: nativeSample, chinese: chinese)
    }

    private func chooseSampleFile() {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.json]
        panel.allowsMultipleSelection = false
        guard let window = NSApp.keyWindow else { return }
        panel.beginSheetModal(for: window) { result in
            guard result == .OK, let url = panel.url, url != sampleFile else { return }
            localSample = nil
            selected = .claude
            sampleFile = url
            updateNativeCapsule()
        }
    }

    private func watchSampleFile() async {
        guard let url = sampleFile else { return }
        while !Task.isCancelled {
            let sample = await Task.detached {
                ClaudeCodeStatusLineSample.readLocalFile(at: url)
            }.value
            guard !Task.isCancelled, sampleFile == url else { return }
            readTime = Date()
            localSample = sample
            updateNativeCapsule()
            do {
                try await Task.sleep(for: .seconds(1))
            } catch {
                return
            }
        }
    }
}

@MainActor @Observable
private final class ClaudeCodeNativeCapsulePreview {
    private let defaults = UserDefaults(suiteName: "com.readycheck.claude-preview.capsule") ?? .standard
    private var controller: AggregateCapsuleWindowController?
    private var model: ReadyCheckAppModel?
    private(set) var isVisible = false

    func show(sample: ClaudeCodeStatusLineSample?, chinese: Bool) {
        let fixtureDirectory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let model = ReadyCheckAppModel(
            credentialStore: InMemoryCredentialStore(),
            museConnection: MuseConnection(defaults: defaults),
            deepSeekAlertStore: DeepSeekBalanceAlertStore(fileURL: fixtureDirectory.appendingPathComponent("alerts.json")),
            quotaHistoryStore: QuotaHistoryStore(fileURL: fixtureDirectory.appendingPathComponent("history.json")),
            quotaReminderStore: QuotaReminderStore(fileURL: fixtureDirectory.appendingPathComponent("reminders.json")),
            widgetVisibilityDefaults: defaults,
            resetCreditAutomation: ResetCreditAutomation(fileURL: fixtureDirectory.appendingPathComponent("reset-cards.json"))
        )
        model.claudeCodeCapsulePreviewEnabled = true
        model.codexOAuthStatus = .connected
        let now = Date()
        let windows = [(300, 82.0, "5h"), (10_080, 64.0, "7d")].map { minutes, remaining, period in
            QuotaWindow(id: period, labelKey: "quota.window.codex." + period, kind: .rolling,
                used: 100 - remaining, limit: 100, remaining: remaining, unit: .percent,
                resetAt: now.addingTimeInterval(Double(minutes) * 60), confidence: .verified, durationMinutes: minutes)
        }
        model.snapshots = [ProviderQuotaSnapshot(providerId: "codex-oauth", displayName: "Codex",
            status: .available, source: .mock, refreshedAt: now, staleAfter: now.addingTimeInterval(300),
            windows: windows, errors: [], ordinaryUsageAllowed: true)]
        let controller = AggregateCapsuleWindowController(defaults: defaults)
        controller.onVisibilityChanged = { [weak self] visible in
            if !visible { self?.close() }
        }
        self.model = model
        self.controller = controller
        update(sample: sample, chinese: chinese)
        controller.show(model: model)
        isVisible = controller.rail?.isVisible == true
    }

    func update(sample: ClaudeCodeStatusLineSample?, chinese: Bool) {
        guard let model else { return }
        model.claudeCodeCapsuleSample = sample
        let language: AppLanguage = chinese ? .zhCN : .enUS
        if model.language != language { model.language = language }
    }

    func close() {
        controller?.close()
        controller = nil
        model = nil
        isVisible = false
    }
}

@MainActor
final class ClaudeCodePreviewApplication: NSObject, NSApplicationDelegate {
    static let bundleIdentifier = "com.readycheck.claude-preview"
    private var window: NSWindow?

    static func run(_ application: NSApplication) {
        let preview = ClaudeCodePreviewApplication()
        application.delegate = preview
        application.setActivationPolicy(.regular)
        withExtendedLifetime(preview) { application.run() }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let menu = NSMenu()
        let appMenu = NSMenu()
        let menuItem = NSMenuItem()
        menuItem.submenu = appMenu
        appMenu.addItem(withTitle: "Quit ReadyCheck Claude Preview",
            action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        menu.addItem(menuItem)
        NSApp.mainMenu = menu

        let window = NSWindow(contentRect: .zero,
            styleMask: [.titled, .closable, .miniaturizable], backing: .buffered, defer: false)
        window.title = "ReadyCheck · Claude Code Preview"
        let host = NSHostingView(rootView: ClaudeCodePreviewControls())
        window.contentView = host
        window.setContentSize(host.fittingSize)
        window.center()
        self.window = window
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }
}
#endif
