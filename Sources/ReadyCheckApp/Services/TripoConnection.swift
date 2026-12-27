import AppKit
import Observation
import SwiftUI
import WebKit

@Observable @MainActor
final class TripoConnection: NSObject, WKNavigationDelegate, WKUIDelegate {
    private let home = URL(string: "https://studio.tripo3d.ai/")!
    private let defaults: UserDefaults
    private let key = "ReadyCheck.tripo.enabled"
    private(set) var enabled: Bool
    private(set) var credits: String?
    private(set) var updated: Date?
    private(set) var clearing = false
    var show: Bool { didSet { defaults.set(!show, forKey: "ReadyCheck.tripo.hidden") } }
    @ObservationIgnored private var window: NSWindow?
    @ObservationIgnored private var web: WKWebView?
    @ObservationIgnored private var task: Task<Void, Never>?
    @ObservationIgnored private var monitor: Task<Void, Never>?
    @ObservationIgnored private var selector = ""
    private let world = WKContentWorld.world(name: "ReadyCheckStudio")

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        enabled = defaults.bool(forKey: key)
        show = !defaults.bool(forKey: "ReadyCheck.tripo.hidden")
        super.init()
    }

    func reading(_ now: Date) -> String? {
        guard enabled, let updated, (0...300).contains(now.timeIntervalSince(updated)) else { return nil }
        return credits
    }

    func start() {
        guard enabled, !clearing, web == nil else { return }
        let config = WKWebViewConfiguration()
        config.websiteDataStore = WKWebsiteDataStore(forIdentifier: UUID(uuidString: "03C9DC7B-D380-492A-A43E-283CE0E7223B")!)
        let view = WKWebView(frame: NSRect(x: 0,y: 0,width: 1180,height: 800), configuration: config)
        view.navigationDelegate = self
        view.uiDelegate = self
        web = view
        refresh()
        monitor = Task { [weak self] in
            while !Task.isCancelled {
                do { try await Task.sleep(for: .seconds(60)) } catch { return }
                guard let self else { return }
                self.refresh()
            }
        }
    }

    func connect(chinese: Bool) {
        guard !clearing else { return }
        enabled = true
        defaults.set(true, forKey: key)
        start()
        guard let web else { return }
        if window == nil {
            let panel = NSWindow(contentRect: web.frame, styleMask: [.titled,.resizable,.closable,.miniaturizable],
                                 backing: .buffered, defer: false)
            panel.isReleasedWhenClosed = false
            panel.contentView = web
            panel.center()
            window = panel
        }
        window?.title = chinese ? "Tripo Studio · 如未自动识别，请按住 Option 点右上角剩余积分" :
            "Tripo Studio · If needed, Option-click the remaining credit count"
        window?.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        observe()
    }

    func refresh() {
        guard enabled, let web else { return }
        if window?.isVisible == true { observe(); return }
        task?.cancel()
        web.load(URLRequest(url: home, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 25))
    }

    func disconnect() async {
        enabled = false
        defaults.set(false,forKey:key)
        clearing = true
        monitor?.cancel()
        task?.cancel()
        credits = nil
        updated = nil
        selector = ""
        window?.close()
        window = nil
        web?.stopLoading()
        let store = web?.configuration.websiteDataStore
        web = nil
        await store?.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(),modifiedSince: .distantPast)
        clearing = false
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if webView === web { observe() }
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        guard webView === web else { return }
        task?.cancel()
        if window?.isVisible == true { credits = nil; updated = nil }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if navigationAction.request.url?.scheme == "https" { webView.load(navigationAction.request) }
        return nil
    }

    private func observe() {
        task?.cancel()
        guard let view = web, let file = ReadyCheckResources.url(forResource: "TripoStudio", withExtension: "js"),
              let script = try? String(contentsOf: file, encoding: .utf8) else { return }
        task = Task { [weak self, weak view] in
            var attempts = 0
            while !Task.isCancelled {
                guard let self, let view, self.enabled, view === self.web else { return }
                if view.url?.host == self.home.host, view.url?.scheme == "https", !view.isLoading {
                    let raw = try? await view.callAsyncJavaScript("globalThis.__rcStudioSaved=saved;return " + script,
                        arguments: ["saved":self.selector], in:nil, contentWorld:self.world)
                    guard !Task.isCancelled, self.enabled, self.web === view else { return }
                    if let result = raw as? [String:Any], let amount = result["value"] as? NSNumber,
                       amount.doubleValue.isFinite, amount.doubleValue >= 0 {
                        self.credits = amount.stringValue
                        self.updated = Date()
                        self.selector = result["selector"] as? String ?? ""
                        self.window?.orderOut(nil)
                        return
                    }
                }
                attempts += 1
                if attempts >= 12 {
                    self.credits = nil
                    self.updated = nil
                    if self.window?.isVisible != true { return }
                }
                do { try await Task.sleep(for:.seconds(1)) } catch { return }
            }
        }
    }
}

struct TripoControls: View {
    let connection: TripoConnection
    let chinese: Bool
    var body: some View {
        VStack(alignment:.leading,spacing:12) {
            Label("Tripo Studio", systemImage:"cube").font(.headline)
            Text(chinese ? "网页创作积分" : "Studio creation credits").foregroundStyle(.secondary)
            Text(connection.reading(Date()) ?? "—").font(.title2.bold()).monospacedDigit()
            if let date = connection.updated { Text(date,style:.time).font(.caption) }
            Text(chinese ? "登录后自动读取。若未识别，按住 Option 点击网页右上角的剩余积分。每分钟刷新，不创建生成任务。" :
                "Sign in to read credits. If needed, Option-click the remaining credit count. Refreshes every minute without creating jobs.")
                .font(.callout).foregroundStyle(.secondary)
            HStack {
                Button(chinese ? "登录 Tripo Studio" : "Sign in to Studio") { connection.connect(chinese:chinese) }
                if connection.enabled {
                    Button(chinese ? "刷新" : "Refresh") { connection.refresh() }
                    Button(chinese ? "断开" : "Disconnect") { Task { await connection.disconnect() } }
                }
            }.disabled(connection.clearing)
        }.frame(maxWidth:.infinity,alignment:.leading)
    }
}
