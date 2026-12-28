import AppKit
import CoreServices
import Observation
import OSLog
import ReadyCheckCore
import Security
import ServiceManagement
import SwiftUI

enum CodexOAuthConnectionStatus: Equatable {
    case notConnected
    case waitingForCallback
    case exchanging
    case connected
    case credentialStorageFailed
    case failed
}

enum AppUpdateStatus: Equatable {
    case idle
    case checking
    case upToDate
    case updateAvailable(AppUpdate)
    case failed
}

enum LaunchAtLoginStatus: Equatable {
    case disabled
    case enabled
    case requiresApproval
    case unavailable
    case incompleteInstallation
    case failed
}

@MainActor private var readyCheckApplicationDelegate: ReadyCheckApplication?

@main
@MainActor
final class ReadyCheckApplication: NSObject, NSApplicationDelegate {
    private let appModel = ReadyCheckAppModel()
    private var mainWindow: NSWindow?
    private var statusBarController: StatusBarController?

    override init() {
        super.init()
        appModel.openMainWindow = { [weak self] in
            self?.showMainWindow()
            NSApp.activate(ignoringOtherApps: true)
        }
        appModel.onLanguageChanged = { [weak self] in self?.configureMainMenu() }
    }

    static func main() {
        if ClaudeStatusSession.handleCommand(CommandLine.arguments) { return }
        let application = NSApplication.shared
        #if DEBUG
        if Bundle.main.bundleIdentifier == ClaudeCodePreviewApplication.bundleIdentifier {
            ClaudeCodePreviewApplication.run(application)
            return
        }
        #endif
        #if !READYCHECK_CLAUDE_DEV
        if Bundle.main.bundleURL.pathExtension == "app" {
            let status = LSRegisterURL(Bundle.main.bundleURL as CFURL, true)
            if status != noErr {
                Logger(subsystem: "com.readycheck.app", category: "app-registration")
                    .error("Application registration failed: \(status)")
            }
        }
        #endif
        let delegate = ReadyCheckApplication()
        readyCheckApplicationDelegate = delegate
        application.delegate = delegate
        application.setActivationPolicy(.regular)
        application.finishLaunching()
        application.run()
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        NotificationCenter.default.addObserver(
            self, selector: #selector(widgetOcclusionDidChange),
            name: NSWindow.didChangeOcclusionStateNotification, object: nil
        )
        NSWorkspace.shared.notificationCenter.addObserver(
            self, selector: #selector(systemDidWake), name: NSWorkspace.didWakeNotification, object: nil
        )
        configureMainMenu()
        configureStatusBarItem()
        let event = NSAppleEventManager.shared().currentAppleEvent
        let atLogin = event?.paramDescriptor(forKeyword: AEKeyword(keyAEPropData))?.enumCodeValue == keyAELaunchedAsLogInItem
            || event?.paramDescriptor(forKeyword: AEKeyword(keyAELaunchedAsLogInItem)) != nil
        if !atLogin { showMainWindow() }
        Task {
            await appModel.reloadNotificationReadiness()
            await appModel.reloadQuotaHistory()
            await appModel.reloadReminderHistory()
            await appModel.startConnectedServices()
            appModel.startRateLimitMonitoring()
            await appModel.checkForUpdates(isManual: false)
            appModel.restoreFloatingWidgetIfNeeded()
            appModel.restoreNotchStatusIfNeeded()
            #if READYCHECK_CLAUDE_DEV
            if ProcessInfo.processInfo.environment["READYCHECK_REPORT_CONNECTION_RECOVERY"] == "1" {
                for delay in [0, 18] {
                    if delay > 0 { try? await Task.sleep(for: .seconds(delay)) }
                    let visible = appModel.quickDisplayServices.map(\.rawValue).joined(separator: ",")
                    let codex = appModel.snapshots.first { $0.providerId == "codex-oauth" }
                    let deepSeek = appModel.deepSeek
                    let muse = appModel.muse
                    Logger(subsystem: "com.readycheck.app", category: "DevelopmentRecovery").notice(
                        "visible=\(visible, privacy: .public) codexState=\(String(describing: self.appModel.codexOAuthStatus), privacy: .public) codexKeychain=\(codex?.errors.contains("oauth.error.keychainUnavailable") == true, privacy: .public) deepSeekKeychain=\(deepSeek.credentialError, privacy: .public) deepSeekBusy=\(deepSeek.isBusy, privacy: .public) deepSeekError=\(String(describing: deepSeek.error), privacy: .public) museBusy=\(muse.isBusy, privacy: .public) museError=\(String(describing: muse.error), privacy: .public)"
                    )
                }
            }
            #endif
        }
        if !atLogin { NSApp.activate(ignoringOtherApps: true) }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        showMainWindow()
        sender.activate(ignoringOtherApps: true)
        return true
    }

    func applicationDidBecomeActive(_ notification: Notification) {
        Task {
            await appModel.reloadNotificationReadiness()
            appModel.reloadLaunchAtLoginStatus()
            await appModel.refreshClaudeCodeLogin()
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        false
    }

    func applicationWillTerminate(_ notification: Notification) {
        NotificationCenter.default.removeObserver(self)
        NSWorkspace.shared.notificationCenter.removeObserver(self)
        appModel.stopRateLimitMonitoring()
        appModel.stopResetCreditAutomation()
        appModel.claudeCodeCapsuleSource.stop()
        appModel.stopCodexMonitoring()
        appModel.stopDeepSeekMonitoring()
    }

    @objc private func systemDidWake() {
        appModel.refreshAfterWake()
    }

    @objc private func widgetOcclusionDidChange(_ notification: Notification) {
        guard let window = notification.object as? NSPanel,
              window.collectionBehavior.contains(.stationary) else { return }
        Logger(subsystem: "com.readycheck.app", category: "widget-spaces").debug(
            "Widget visible=\(window.occlusionState.contains(.visible)) activeSpace=\(window.isOnActiveSpace) behavior=\(window.collectionBehavior.rawValue)"
        )
    }

    private func configureStatusBarItem() {
        guard statusBarController == nil else { return }

        statusBarController = StatusBarController(model: appModel) { [weak self] in
            self?.showMainWindow()
            NSApp.activate(ignoringOtherApps: true)
        }
    }

    private func configureMainMenu() {
        NSApp.mainMenu = Self.makeMainMenu(localization: appModel.localization, target: self)
    }

    static func makeMainMenu(localization: LocalizationService, target: AnyObject) -> NSMenu {
        let mainMenu = NSMenu()
        let appMenuItem = NSMenuItem()
        let appMenu = NSMenu()
        let fileMenuItem = NSMenuItem()
        let fileMenu = NSMenu(title: localization.text("menu.file"))

        appMenu.addItem(
            withTitle: localization.text("about.menuItem"),
            action: #selector(showAboutWindow),
            keyEquivalent: ""
        ).target = target
        appMenu.addItem(.separator())
        appMenu.addItem(
            withTitle: localization.text("action.quit"),
            action: #selector(NSApplication.terminate(_:)),
            keyEquivalent: "q"
        )

        appMenuItem.submenu = appMenu
        mainMenu.addItem(appMenuItem)

        fileMenu.addItem(
            withTitle: localization.text("action.closeWindow"),
            action: #selector(NSWindow.performClose(_:)),
            keyEquivalent: "w"
        )
        fileMenuItem.submenu = fileMenu
        mainMenu.addItem(fileMenuItem)
        let viewItem = NSMenuItem()
        let viewMenu = NSMenu(title: localization.text("menu.view"))
        for (index, page) in MainWindowPage.allCases.enumerated() {
            let item = NSMenuItem(title: localization.text(page.titleKey),
                action: #selector(showPage(_:)), keyEquivalent: page.shortcut)
            item.tag = index
            item.target = target
            viewMenu.addItem(item)
        }
        viewMenu.addItem(.separator())
        let fullscreen = NSMenuItem(title: localization.text("menu.fullscreen"),
            action: #selector(toggleFullScreen(_:)), keyEquivalent: "f")
        fullscreen.keyEquivalentModifierMask = [.command, .control]
        fullscreen.target = target
        viewMenu.addItem(fullscreen)
        viewItem.submenu = viewMenu
        mainMenu.addItem(viewItem)
        return mainMenu
    }

    @objc
    private func showAboutWindow() {
        appModel.showAboutWindow()
    }

    @objc private func showPage(_ item: NSMenuItem) {
        guard MainWindowPage.allCases.indices.contains(item.tag) else { return }
        appModel.navigateToMainPage(MainWindowPage.allCases[item.tag])
        showMainWindow()
    }

    @objc private func toggleFullScreen(_ sender: Any?) {
        showMainWindow()
        mainWindow?.toggleFullScreen(sender)
    }

    fileprivate func showMainWindow() {
        if let mainWindow {
            mainWindow.makeKeyAndOrderFront(nil)
            mainWindow.orderFrontRegardless()
            return
        }

        let window = ReadyCheckMainWindow(
            contentRect: NSRect(x: 0, y: 0, width: 740, height: 760),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.minSize = NSSize(width: 740, height: 648)
        window.setContentSize(NSSize(width: 900, height: 760))
        window.title = "ReadyCheck"
        window.isReleasedWhenClosed = false
        window.collectionBehavior = [.moveToActiveSpace, .managed]
        window.backgroundColor = .windowBackgroundColor
        window.isOpaque = true
        window.center()
        window.contentView = NSHostingView(rootView: SettingsView(model: appModel, navigationFocus: window.navigationFocus))
        window.makeKeyAndOrderFront(nil)
        window.orderFrontRegardless()
        mainWindow = window
    }
}

@MainActor
@Observable
final class ReadyCheckAppModel {
    private static let widgetAlwaysOnTopDefaultsKey = "ReadyCheck.widgetAlwaysOnTop.v1"
    private static let notchStatusVisibleDefaultsKey = "ReadyCheck.notchStatusVisible.v1"
    private static let oauthLogger = Logger(subsystem: "com.readycheck.app", category: "oauth")

    let deepSeek: DeepSeekConnection
    let tripo: TripoConnection
    var tripoSelected = false
    let muse: MuseConnection
    var deepSeekAlertRules: [DeepSeekBalanceAlertRule] = []
    var deepSeekAlertStorageError = false

    @ObservationIgnored
    private let deepSeekAlertStore: DeepSeekBalanceAlertStore

    @ObservationIgnored
    private var codexMonitoringTask: Task<Void, Never>?
    private var deepSeekMonitoringTask: Task<Void, Never>?

    var mainWindowPage: MainWindowPage = .overview
    var mainNavigationRequest = UUID()
    var serviceSettingsTarget: ServiceSettingsTarget = .codex
    var serviceSettingsReturnPage: MainWindowPage = .overview
    var mainSettingsSection: MainSettingsSection = .reminders
    var settingsHasReturn = false
    var settingsReturnToCatalog = false
    var showServiceCatalog = false
    private var settingsOriginService: ServiceSettingsTarget = .codex
    var selectedService = ServiceSettingsTarget(rawValue: UserDefaults.standard.string(forKey: "ReadyCheck.selectedService.v1") ?? "")
        ?? (UserDefaults.standard.bool(forKey: "ReadyCheck.selectedDeepSeek.v1") ? .deepSeek : .codex) {
        didSet {
            UserDefaults.standard.set(selectedService.rawValue, forKey: "ReadyCheck.selectedService.v1")
            UserDefaults.standard.set(selectedService == .deepSeek, forKey: "ReadyCheck.selectedDeepSeek.v1")
        }
    }
    private static let quickDisplaySelectionKey = "ReadyCheck.quickDisplayServices.v1"
    var quickDisplaySelection: Set<ServiceSettingsTarget> {
        didSet {
            widgetVisibilityDefaults.set(ServiceSettingsTarget.allCases
                .filter(quickDisplaySelection.contains).map(\.rawValue), forKey: Self.quickDisplaySelectionKey)
        }
    }
    var selectedDeepSeek: Bool {
        get { selectedService == .deepSeek }
        set { selectedService = newValue ? .deepSeek : .codex }
    }
    var selectedMuse: Bool { selectedService == .muse }
    var language = AppLanguage(rawValue: UserDefaults.standard.string(forKey: "ReadyCheck.language.v1") ?? "") ?? .zhCN {
        didSet {
            guard language != oldValue else { return }
            UserDefaults.standard.set(language.rawValue, forKey: "ReadyCheck.language.v1")
            onLanguageChanged?()
        }
    }
    var widgetVisible: Bool {
        didSet {
            guard widgetVisible != oldValue else { return }

            guard !isSyncingWidgetVisibilityFromWindow else { return }
            WidgetVisibilityPreference.set(widgetVisible, defaults: widgetVisibilityDefaults)

            if widgetVisible {
                showSelectedWidget()
            } else {
                clearWidgetSnooze()
                floatingWindowController.close()
                bubbleWindowController.close()
                aggregateWindowController.close()
            }
        }
    }
    var widgetAlwaysOnTop: Bool = UserDefaults.standard.object(forKey: widgetAlwaysOnTopDefaultsKey) as? Bool ?? true {
        didSet {
            UserDefaults.standard.set(widgetAlwaysOnTop, forKey: Self.widgetAlwaysOnTopDefaultsKey)
            floatingWindowController.updateLevel(alwaysOnTop: widgetAlwaysOnTop)
            bubbleWindowController.updateLevel(alwaysOnTop: widgetAlwaysOnTop)
            aggregateWindowController.updateLevel(alwaysOnTop: widgetAlwaysOnTop)
        }
    }
    var widgetHideInFullscreen: Bool = UserDefaults.standard.object(forKey: "ReadyCheck.widgetHideInFullscreen.v1") as? Bool ?? true {
        didSet {
            guard widgetHideInFullscreen != oldValue else { return }
            UserDefaults.standard.set(widgetHideInFullscreen, forKey: "ReadyCheck.widgetHideInFullscreen.v1")
            floatingWindowController.updateFullscreenBehavior(hideInFullscreen: widgetHideInFullscreen)
            bubbleWindowController.updateFullscreenBehavior(hideInFullscreen: widgetHideInFullscreen)
            aggregateWindowController.updateFullscreenBehavior(hideInFullscreen: widgetHideInFullscreen)
            notchWindowController.updateFullscreenBehavior(hideInFullscreen: widgetHideInFullscreen)
        }
    }
    var widgetPresentation: WidgetPresentation = WidgetPresentationPreference.value() {
        didSet {
            guard widgetPresentation != oldValue else { return }
            WidgetPresentationPreference.set(widgetPresentation)
            if !widgetVisible {
                widgetVisible = true
                return
            }
            isSwitchingWidgetPresentation = true
            floatingWindowController.close()
            bubbleWindowController.close()
            aggregateWindowController.close()
            isSwitchingWidgetPresentation = false
            showSelectedWidget()
        }
    }
    var widgetDisplayMode: WidgetDisplayMode = WidgetDisplayModePreference.value() {
        didSet {
            WidgetDisplayModePreference.set(widgetDisplayMode)
        }
    }
    var capsulePeriod: CapsulePeriod = .automatic {
        didSet { widgetVisibilityDefaults.set(capsulePeriod.rawValue, forKey: "ReadyCheck.capsulePeriod.v1") }
    }
    var notchQuotaSelection = NotchQuotaSelection.value() {
        didSet { notchQuotaSelection.persist(windows: snapshots.first { $0.providerId == "codex-oauth" }?.windows ?? []) }
    }
    var notchShowsBothQuotas = UserDefaults.standard.object(forKey: "ReadyCheck.notchShowsBothQuotas.v1") as? Bool ?? true {
        didSet { UserDefaults.standard.set(notchShowsBothQuotas, forKey: "ReadyCheck.notchShowsBothQuotas.v1") }
    }
    var notchStatusVisible: Bool = UserDefaults.standard.bool(forKey: notchStatusVisibleDefaultsKey) {
        didSet {
            guard notchStatusVisible != oldValue else { return }
            UserDefaults.standard.set(notchStatusVisible, forKey: Self.notchStatusVisibleDefaultsKey)
            if notchStatusVisible {
                if widgetVisible { widgetVisible = false }
                notchWindowController.show(model: self)
            } else {
                notchWindowController.close()
            }
        }
    }
    var mockProviderEnabled = false {
        didSet {
            rebuildStoreIfConfigurationChanged(oldValue: oldValue, newValue: mockProviderEnabled)
        }
    }
    var localCodexProviderEnabled = false {
        didSet {
            rebuildStoreIfConfigurationChanged(oldValue: oldValue, newValue: localCodexProviderEnabled)
        }
    }
    var codexOAuthProviderEnabled = true {
        didSet {
            rebuildStoreIfConfigurationChanged(oldValue: oldValue, newValue: codexOAuthProviderEnabled)
        }
    }
    var snapshots: [ProviderQuotaSnapshot] = []
    var claudeCodeCapsulePreviewEnabled = false
    var claudeCodeCapsuleSample: ClaudeCodeStatusLineSample?
    let claudeCodeCapsuleSource = ClaudeCodeCapsuleSource()
    var claudeCodeCLIConnection = ClaudeCodeCLIConnection()
    var claudeCodeConnectionSelected = false
    var showClaudeInCapsule: Bool {
        didSet { widgetVisibilityDefaults.set(!showClaudeInCapsule, forKey: "ReadyCheck.hideClaudeInCapsule") }
    }

    var quotaHistorySamples: [QuotaHistorySample] = []
    var hasUnassignedLegacyHistory = false
    var recoveryReminderRequest: QuotaRecoveryRequest?
    var resetExpiryReminderEnabled = true
    var resetExpiryLeadHours = QuotaReminderEvaluator.manualResetLeadHours
    var isUpdatingResetExpiryReminder = false
    var resetExpiryReminderSaveFailed = false
    var automaticRecoveryEnabled = true
    var recoveryReminderSaveFailed = false
    var lowQuotaThreshold = 0
    var isUpdatingLowQuotaReminder = false
    var lowQuotaReminderSaveFailed = false
    var isUpdatingRecoveryReminder = false
    private var recoveryReminderAccount: String?
    var resetCreditStatus = ResetCreditAutomationStatus(enabled: false, status: .off, updatedAt: nil)
    var isUpdatingResetCreditAutomation = false
    var resetCreditSaveFailed = false
    var canEnableResetCredits: Bool { codexOAuthStatus == .connected && recoveryReminderAccount?.isEmpty == false }
    var resetCreditAuthorizationAccount: String? { canEnableResetCredits ? recoveryReminderAccount : nil }
    var resetCreditRecords: [ResetCreditExecutionRecord] = []
    var resetCreditHistoryUnavailable = false
    var resetCreditChecks: [ResetCreditCheckRecord] = []
    var resetCreditChecksUnavailable = false
    private var resetCreditRecordsAccount: String?
    var resetCreditDetailSelection: ResetCreditDetailSelection?
    var resetCreditRulesNavigationRequest: UUID?
    var reminderHistoryRecords: [QuotaReminderHistoryRecord] = []
    var notificationReadiness: NotificationReadiness = .checking
    var testNotificationResult: TestNotificationResult = .idle
    var isRefreshing = false
    var lastRefreshAt: Date?
    var lastSuccessfulRefreshAt: Date?
    var widgetSnoozedUntil: Date? = WidgetSnoozePreference.value()
    var codexOAuthStatus: CodexOAuthConnectionStatus = .notConnected
    var codexOAuthCallbackURL = ""
    var codexOAuthStatusMessage: String?
    var codexOAuthLoginEmail: String?
    var codexEventMonitorStatus: CodexAppServerMonitorStatus = .stopped
    var updateStatus: AppUpdateStatus = .idle
    var launchAtLoginStatus: LaunchAtLoginStatus = .disabled
    var updatePromptState = UpdatePromptState()

    @ObservationIgnored
    private let widgetVisibilityDefaults: UserDefaults

    @ObservationIgnored
    private let credentialStore: any CredentialStore

    @ObservationIgnored
    private let codexOAuthClient: CodexOAuthClient

    @ObservationIgnored
    private let updateChecker: GitHubReleaseUpdateChecker

    @ObservationIgnored
    private let quotaHistoryStore: QuotaHistoryStore

    @ObservationIgnored
    private let quotaReminderStore: QuotaReminderStore

    @ObservationIgnored private let resetCreditAutomation: ResetCreditAutomation
    @ObservationIgnored private let resetCreditClient: any ResetCreditServicing
    @ObservationIgnored private var resetCreditTask: Task<Void, Never>?
    @ObservationIgnored private var resetCreditCheckRunning = false

    @ObservationIgnored
    private let quotaNotificationService: QuotaNotificationService

    @ObservationIgnored
    private let codexAppServerClient: any CodexAppServerReading

    @ObservationIgnored private let codexQuotaClient: CodexQuotaHTTPClient
    @ObservationIgnored private var loadedSavedAccountContext = false
    @ObservationIgnored private var connectionStatusRevision = 0

    @ObservationIgnored
    private let rateLimitMonitor: CodexAppServerRateLimitMonitor

    @ObservationIgnored
    private var store: QuotaStore

    @ObservationIgnored
    private var storeGeneration = 0

    @ObservationIgnored
    private var refreshRequestID = 0

    @ObservationIgnored
    private let floatingWindowController = FloatingWindowController()

    @ObservationIgnored
    private let bubbleWindowController = BubbleWindowController()
    @ObservationIgnored
    private let aggregateWindowController = AggregateCapsuleWindowController()

    @ObservationIgnored
    private let notchWindowController = NotchWindowController()

    @ObservationIgnored
    private let aboutWindowController = AboutWindowController()

    @ObservationIgnored
    var onLanguageChanged: (() -> Void)?

    @ObservationIgnored
    var openMainWindow: (() -> Void)?

    @ObservationIgnored
    private var pendingCodexOAuthSession: CodexOAuthSession?

    @ObservationIgnored
    private var wasConnectedBeforePendingAuthorization = false

    @ObservationIgnored
    private var oauthCallbackServer: OAuthLoopbackCallbackServer?

    @ObservationIgnored
    private var isSyncingWidgetVisibilityFromWindow = false

    @ObservationIgnored
    private var isSwitchingWidgetPresentation = false

    @ObservationIgnored
    private var rateLimitEventRefreshTask: Task<Void, Never>?

    @ObservationIgnored
    private var widgetSnoozeTask: Task<Void, Never>?

    init(
        credentialStore: any CredentialStore = KeychainCredentialStore(),
        deepSeekConnection: DeepSeekConnection? = nil,
        museConnection: MuseConnection? = nil,
        deepSeekAlertStore: DeepSeekBalanceAlertStore? = nil,
        codexQuotaClient: CodexQuotaHTTPClient = CodexQuotaHTTPClient(),
        codexOAuthClient: CodexOAuthClient = CodexOAuthClient(),
        updateChecker: GitHubReleaseUpdateChecker = GitHubReleaseUpdateChecker(),
        quotaHistoryStore: QuotaHistoryStore? = nil,
        quotaReminderStore: QuotaReminderStore? = nil,
        codexAppServerClient: any CodexAppServerReading = CodexAppServerClient(),
        rateLimitMonitor: CodexAppServerRateLimitMonitor = CodexAppServerRateLimitMonitor(),
        quotaNotificationService: QuotaNotificationService? = nil,
        widgetVisibilityDefaults: UserDefaults = .standard,
        resetCreditAutomation: ResetCreditAutomation? = nil,
        resetCreditClient: any ResetCreditServicing = CodexResetCreditClient()
    ) {
        self.resetCreditAutomation = resetCreditAutomation ?? ResetCreditAutomation(fileURL:
            Self.defaultQuotaReminderURL.deletingLastPathComponent().appendingPathComponent("reset-credit-automation.json"))
        self.resetCreditClient = resetCreditClient
        self.tripo = TripoConnection(defaults:widgetVisibilityDefaults)
        self.widgetVisibilityDefaults = widgetVisibilityDefaults
        self.capsulePeriod = CapsulePeriod(rawValue: widgetVisibilityDefaults.string(forKey: "ReadyCheck.capsulePeriod.v1") ?? "") ?? .automatic
        self.showClaudeInCapsule = !widgetVisibilityDefaults.bool(forKey: "ReadyCheck.hideClaudeInCapsule")
        self.quickDisplaySelection = Set(widgetVisibilityDefaults.stringArray(forKey: Self.quickDisplaySelectionKey)?
            .compactMap(ServiceSettingsTarget.init(rawValue:)) ?? ServiceSettingsTarget.allCases)
        self.widgetVisible = WidgetVisibilityPreference.value(defaults: widgetVisibilityDefaults)
        self.credentialStore = credentialStore
        self.deepSeek = deepSeekConnection ?? DeepSeekConnection(store: credentialStore)
        self.muse = museConnection ?? MuseConnection()
        let appSupport = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
        self.deepSeekAlertStore = deepSeekAlertStore ?? DeepSeekBalanceAlertStore(fileURL: appSupport.appendingPathComponent("ReadyCheck/deepseek-balance-alerts.json"))
        self.codexOAuthClient = codexOAuthClient
        self.updateChecker = updateChecker
        self.codexAppServerClient = codexAppServerClient
        self.codexQuotaClient = codexQuotaClient
        self.rateLimitMonitor = rateLimitMonitor
        self.quotaHistoryStore = quotaHistoryStore ?? QuotaHistoryStore(
            fileURL: Self.defaultQuotaHistoryURL.deletingLastPathComponent().appendingPathComponent("quota-history-v2.json"),
            legacyFileURL: Self.defaultQuotaHistoryURL
        )
        self.quotaReminderStore = quotaReminderStore ?? QuotaReminderStore(fileURL: Self.defaultQuotaReminderURL)
        self.quotaNotificationService = quotaNotificationService ?? QuotaNotificationService()
        self.store = QuotaStore(
            registry: ProviderRegistry(
                configurations: ProviderConfiguration.defaults,
                credentialStore: credentialStore,
                codexAppServerClient: codexAppServerClient,
                codexQuotaClient: codexQuotaClient
            )
        )
        self.deepSeek.onReading = { [weak self] id, snapshot in
            await self?.processDeepSeekAlerts(connectionID: id, snapshot: snapshot)
        }
        self.quotaNotificationService.onOpenDeepSeekNotification = { [weak self] in
            guard let self else { return }
            self.selectedDeepSeek = true
            self.mainWindowPage = .overview
            self.openMainWindow?()
        }
        self.quotaNotificationService.onOpenNotification = { [weak self] in
            guard let self else { return }
            self.mainWindowPage = .notifications
            self.openMainWindow?()
            Task { await self.reloadReminderHistory() }
        }
        self.floatingWindowController.onVisibilityChanged = { [weak self] isVisible in
            self?.syncWidgetVisibilityFromWindow(isVisible)
        }
        self.bubbleWindowController.onVisibilityChanged = { [weak self] isVisible in
            self?.syncWidgetVisibilityFromWindow(isVisible)
        }
        self.aggregateWindowController.onVisibilityChanged = { [weak self] isVisible in
            self?.syncWidgetVisibilityFromWindow(isVisible)
        }
        self.bubbleWindowController.onNotchAttachment = { [weak self] in
            self?.notchStatusVisible = true
        }
        self.notchWindowController.onNotchDetachment = { [weak self] pointer in
            self?.detachNotch(at: pointer)
        }
        reloadLaunchAtLoginStatus()
    }

    var localization: LocalizationService {
        LocalizationService(language: language)
    }

    var providerConfigurations: [ProviderConfiguration] {
        [
            ProviderConfiguration(provider: .mock, isEnabled: mockProviderEnabled),
            ProviderConfiguration(provider: .localCodex, isEnabled: localCodexProviderEnabled),
            ProviderConfiguration(provider: .codexOAuth, isEnabled: codexOAuthProviderEnabled)
        ]
    }

    func hasStaleSnapshots(now: Date) -> Bool {
        snapshots.contains { $0.isStale(now: now) }
    }

    func restoreFloatingWidgetIfNeeded() {
        if WidgetSnoozePreference.isActive(widgetSnoozedUntil) {
            scheduleWidgetResume()
            return
        }
        clearWidgetSnooze()
        guard widgetVisible else { return }
        if notchStatusVisible {
            widgetVisible = false
            return
        }
        showSelectedWidget()
    }

    private func showSelectedWidget() {
        guard !WidgetSnoozePreference.isActive(widgetSnoozedUntil) else { return }
        if notchStatusVisible { notchStatusVisible = false }
        switch widgetPresentation {
        case .card: floatingWindowController.show(model: self)
        case .bubble: bubbleWindowController.show(model: self)
        case .aggregate: aggregateWindowController.show(model: self)
        }
    }

    var notchStatusAvailable: Bool {
        notchWindowController.isAvailable
    }

    func restoreNotchStatusIfNeeded() {
        guard notchStatusVisible else { return }
        notchWindowController.show(model: self)
    }

    func requestNotificationAuthorizationIfNeeded() async {
        await quotaNotificationService.requestAuthorizationIfNeeded()
        notificationReadiness = await quotaNotificationService.readiness()
    }

    func reloadNotificationReadiness() async {
        notificationReadiness = await quotaNotificationService.readiness()
    }

    func sendTestNotification() async {
        testNotificationResult = .sending
        let delivered = await quotaNotificationService.sendTestNotification(localization: localization)
        notificationReadiness = await quotaNotificationService.readiness()
        testNotificationResult = delivered ? .delivered : .failed
    }

    func openNotificationSettings() {
        let urls = [
            "x-apple.systempreferences:com.apple.Notifications-Settings.extension?bundleId=com.readycheck.app",
            "x-apple.systempreferences:com.apple.preference.notifications"
        ]
        for value in urls {
            guard let url = URL(string: value), NSWorkspace.shared.open(url) else { continue }
            return
        }
    }

    func reloadLaunchAtLoginStatus() {
        guard LaunchAtLoginInstallation.isComplete(at: Bundle.main.bundleURL) else {
            launchAtLoginStatus = .incompleteInstallation
            return
        }
        switch SMAppService.mainApp.status {
        case .notRegistered:
            launchAtLoginStatus = .disabled
        case .enabled:
            launchAtLoginStatus = .enabled
        case .requiresApproval:
            launchAtLoginStatus = .requiresApproval
        case .notFound:
            launchAtLoginStatus = .unavailable
        @unknown default:
            launchAtLoginStatus = .unavailable
        }
    }

    func setLaunchAtLoginEnabled(_ enabled: Bool) {
        guard LaunchAtLoginInstallation.isComplete(at: Bundle.main.bundleURL) else {
            launchAtLoginStatus = .incompleteInstallation
            return
        }
        do {
            if enabled {
                try SMAppService.mainApp.register()
            } else {
                try SMAppService.mainApp.unregister()
            }
            reloadLaunchAtLoginStatus()
        } catch {
            let serviceError = error as NSError
            Logger(subsystem: "com.readycheck.app", category: "login-item").error(
                "Login item update failed: domain=\(serviceError.domain, privacy: .public), code=\(serviceError.code); \(serviceError.localizedDescription, privacy: .private)"
            )
            reloadLaunchAtLoginStatus()
            if launchAtLoginStatus != .requiresApproval {
                launchAtLoginStatus = .failed
            }
        }
    }

    func openLoginItemSettings() {
        guard let url = URL(string: "x-apple.systempreferences:com.apple.LoginItems-Settings.extension") else { return }
        NSWorkspace.shared.open(url)
    }

    func showFloatingWidget() {
        clearWidgetSnooze()
        if widgetVisible {
            showSelectedWidget()
        } else {
            widgetVisible = true
        }
    }

    func detachNotch(at pointer: CGPoint) {
        notchStatusVisible = false
        clearWidgetSnooze()
        widgetPresentation = .bubble
        showFloatingWidget()
        bubbleWindowController.restoreFromNotch(model: self, at: pointer)
    }

    func hideFloatingWidget() {
        clearWidgetSnooze()
        widgetVisible = false
    }

    func snoozeFloatingWidget(minutes: Int) {
        guard widgetVisible, let deadline = WidgetSnoozePreference.deadline(minutes: minutes) else { return }
        widgetSnoozedUntil = deadline
        WidgetSnoozePreference.set(deadline)
        isSwitchingWidgetPresentation = true
        floatingWindowController.close()
        bubbleWindowController.close()
        aggregateWindowController.close()
        isSwitchingWidgetPresentation = false
        scheduleWidgetResume()
    }

    private func clearWidgetSnooze() {
        widgetSnoozeTask?.cancel()
        widgetSnoozeTask = nil
        widgetSnoozedUntil = nil
        WidgetSnoozePreference.set(nil)
    }

    private func scheduleWidgetResume() {
        widgetSnoozeTask?.cancel()
        guard let deadline = widgetSnoozedUntil else { return }
        widgetSnoozeTask = Task { [weak self] in
            do { try await Task.sleep(for: .seconds(max(0, deadline.timeIntervalSinceNow))) }
            catch { return }
            guard let self else { return }
            if WidgetSnoozePreference.isActive(self.widgetSnoozedUntil) {
                self.scheduleWidgetResume()
            } else {
                self.clearWidgetSnooze()
                if self.widgetVisible && !self.notchStatusVisible { self.showSelectedWidget() }
            }
        }
    }

    func resetFloatingWidgetPosition() {
        clearWidgetSnooze()
        if widgetVisible {
            isSwitchingWidgetPresentation = true
            switch widgetPresentation {
            case .card: floatingWindowController.resetPosition(model: self)
            case .bubble: bubbleWindowController.resetPosition(model: self)
            case .aggregate: aggregateWindowController.resetPosition(model: self)
            }
            isSwitchingWidgetPresentation = false
        } else {
            widgetVisible = true
        }
    }

    func openMainWindowFromWidget() {
        openMainWindow?()
    }

    func showAboutWindow() {
        aboutWindowController.show(localization: localization)
    }

    func checkForUpdates(isManual: Bool) async {
        updateStatus = .checking

        do {
            switch try await updateChecker.check(currentVersion: ReadyCheckCore.version) {
            case .upToDate:
                updateStatus = isManual ? .upToDate : .idle
            case .updateAvailable(let update):
                updateStatus = .updateAvailable(update)
            }
        } catch {
            updateStatus = isManual ? .failed : .idle
        }
    }

    func openUpdateReleasePage() {
        guard case .updateAvailable(let update) = updateStatus else { return }
        NSWorkspace.shared.open(update.releaseURL)
    }

    var visibleUpdate: AppUpdate? {
        guard case .updateAvailable(let update) = updateStatus else { return nil }
        guard updatePromptState.shouldShowBanner(for: update) else { return nil }
        return update
    }

    func dismissVisibleUpdate() {
        guard case .updateAvailable(let update) = updateStatus else { return }
        updatePromptState.dismiss(update)
    }

    var isCodexOAuthCallbackInputVisible: Bool {
        codexOAuthStatus == .waitingForCallback || codexOAuthStatus == .exchanging
    }

    private func syncWidgetVisibilityFromWindow(_ isVisible: Bool) {
        guard widgetSnoozedUntil == nil else { return }
        guard !isSwitchingWidgetPresentation else { return }
        guard widgetVisible != isVisible else { return }

        isSyncingWidgetVisibilityFromWindow = true
        widgetVisible = isVisible
        isSyncingWidgetVisibilityFromWindow = false
    }

    var isRetryingCredentialRead = false

    func retryCredentialRead() async {
        guard !isRetryingCredentialRead else { return }
        isRetryingCredentialRead = true
        defer { isRetryingCredentialRead = false }
        do {
            let tokenStore = CodexOAuthTokenStore(credentialStore: KeychainCredentialStore(allowsInteraction: true))
            if let token = try await tokenStore.loadToken() {
                codexOAuthStatus = .connected
                codexOAuthStatusMessage = nil
                codexOAuthLoginEmail = token.loginEmail
                await updateRecoveryReminderAccount(token.accountID)
                await refresh(reason: .manual)
            } else {
                codexOAuthStatus = .notConnected
                codexOAuthStatusMessage = nil
                codexOAuthLoginEmail = nil
            }
        } catch {
            codexOAuthStatus = .credentialStorageFailed
            codexOAuthStatusMessage = codexOAuthMessage(for: error)
        }
    }

    func reloadCodexOAuthConnectionStatus() async {
        let activeStoreGeneration = storeGeneration
        connectionStatusRevision += 1
        let revision = connectionStatusRevision
        do {
            let tokenStore = CodexOAuthTokenStore(credentialStore: credentialStore)
            let token = try await tokenStore.loadToken()
            guard activeStoreGeneration == storeGeneration, revision == connectionStatusRevision else { return }
            if let token {
                codexOAuthStatus = .connected
                codexOAuthStatusMessage = nil
                codexOAuthLoginEmail = token.loginEmail
                await updateRecoveryReminderAccount(token.accountID)
            } else if !isCodexOAuthCallbackInputVisible {
                codexOAuthStatus = .notConnected
                codexOAuthStatusMessage = nil
                codexOAuthLoginEmail = nil
            }
        } catch {
            guard activeStoreGeneration == storeGeneration, revision == connectionStatusRevision else { return }
            codexOAuthStatus = isCredentialStorageError(error) ? .credentialStorageFailed : .failed
            codexOAuthStatusMessage = codexOAuthMessage(for: error)
            codexOAuthLoginEmail = nil
        }
    }

    func beginCodexOAuthConnection(replacingExistingAuthorization: Bool = false) -> URL? {
        do {
            let authorizer = CodexOAuthAuthorizer(
                client: codexOAuthClient,
                tokenStore: CodexOAuthTokenStore(credentialStore: credentialStore)
            )
            let session = try authorizer.begin()
            pendingCodexOAuthSession = session
            wasConnectedBeforePendingAuthorization = replacingExistingAuthorization && codexOAuthStatus == .connected
            codexOAuthProviderEnabled = true
            codexOAuthStatus = .waitingForCallback
            codexOAuthStatusMessage = nil
            if !wasConnectedBeforePendingAuthorization {
                codexOAuthLoginEmail = nil
            }
            startCodexOAuthCallbackServer()
            return session.authorizationURL
        } catch {
            codexOAuthStatus = .failed
            codexOAuthStatusMessage = codexOAuthMessage(for: error)
            return nil
        }
    }

    func completeCodexOAuthConnection(callbackURL: String? = nil) async {
        guard let session = pendingCodexOAuthSession else {
            codexOAuthStatus = .failed
            codexOAuthStatusMessage = localization.text("oauth.error.missingSession")
            return
        }

        let callback = callbackURL ?? codexOAuthCallbackURL

        codexOAuthStatus = .exchanging
        codexOAuthStatusMessage = nil

        do {
            let authorizer = CodexOAuthAuthorizer(
                client: codexOAuthClient,
                tokenStore: CodexOAuthTokenStore(credentialStore: credentialStore)
            )
            let token = try await authorizer.complete(callbackURL: callback, session: session)
            if normalizedEmail(codexOAuthLoginEmail) != normalizedEmail(token.loginEmail) {
                await quotaReminderStore.clearKnownManualResetExpirations()
                await cancelRecoveryReminder()
            }
            pendingCodexOAuthSession = nil
            codexOAuthCallbackURL = ""
            stopCodexOAuthCallbackServer()
            codexOAuthProviderEnabled = true
            codexOAuthStatus = .connected
            codexOAuthLoginEmail = token.loginEmail
            await updateRecoveryReminderAccount(token.accountID)
            wasConnectedBeforePendingAuthorization = false
            rebuildStore()
            await refresh(reason: .manual)
        } catch {
            Self.oauthLogger.error("OAuth authorization failed: \(self.oauthLogSummary(for: error), privacy: .public)")
            pendingCodexOAuthSession = nil
            codexOAuthCallbackURL = ""
            stopCodexOAuthCallbackServer()
            codexOAuthStatus = wasConnectedBeforePendingAuthorization
                ? .connected
                : (isCredentialStorageError(error) ? .credentialStorageFailed : .failed)
            codexOAuthStatusMessage = codexOAuthMessage(for: error)
            if !wasConnectedBeforePendingAuthorization {
                codexOAuthLoginEmail = nil
            }
            wasConnectedBeforePendingAuthorization = false
        }
    }

    func cancelCodexOAuthConnection() {
        pendingCodexOAuthSession = nil
        codexOAuthCallbackURL = ""
        stopCodexOAuthCallbackServer()
        codexOAuthStatus = wasConnectedBeforePendingAuthorization ? .connected : .notConnected
        codexOAuthStatusMessage = nil
        if !wasConnectedBeforePendingAuthorization {
            codexOAuthLoginEmail = nil
        }
        wasConnectedBeforePendingAuthorization = false
    }

    func disconnectCodexOAuth() async {
        do {
            let authorizer = CodexOAuthAuthorizer(
                client: codexOAuthClient,
                tokenStore: CodexOAuthTokenStore(credentialStore: credentialStore)
            )
            try await authorizer.disconnect()
            await quotaReminderStore.clearKnownManualResetExpirations()
            await cancelRecoveryReminder()
            await quotaReminderStore.clearLowQuotaBaseline()
            await updateRecoveryReminderAccount(nil)
            lastSuccessfulRefreshAt = nil
            pendingCodexOAuthSession = nil
            codexOAuthCallbackURL = ""
            stopCodexOAuthCallbackServer()
            codexOAuthStatus = .notConnected
            codexOAuthStatusMessage = nil
            codexOAuthLoginEmail = nil
            codexOAuthProviderEnabled = false
            wasConnectedBeforePendingAuthorization = false
        } catch {
            codexOAuthStatus = isCredentialStorageError(error) ? .credentialStorageFailed : .failed
            codexOAuthStatusMessage = codexOAuthMessage(for: error)
        }
    }

    private func startCodexOAuthCallbackServer() {
        stopCodexOAuthCallbackServer()

        let server = OAuthLoopbackCallbackServer()
        do {
            try server.start(
                onReady: { [weak self] in
                    Task { @MainActor in
                        guard self?.codexOAuthStatus == .waitingForCallback else { return }
                        self?.codexOAuthStatusMessage = self?.localization.text("oauth.callback.listening")
                    }
                },
                onCallback: { [weak self] callbackURL in
                    Task { @MainActor in
                        await self?.completeCodexOAuthConnection(callbackURL: callbackURL)
                    }
                },
                onFailure: { [weak self] error in
                    Task { @MainActor in
                        guard self?.codexOAuthStatus == .waitingForCallback else { return }
                        Self.oauthLogger.error("OAuth callback listener failed: \(String(describing: error), privacy: .public)")
                        self?.codexOAuthStatusMessage = self?.localization.text("oauth.callback.manualFallback")
                    }
                }
            )
            oauthCallbackServer = server
            codexOAuthStatusMessage = localization.text("oauth.callback.starting")
        } catch {
            Self.oauthLogger.error("OAuth callback listener could not start: \(String(describing: error), privacy: .public)")
            codexOAuthStatusMessage = localization.text("oauth.callback.manualFallback")
        }
    }

    private func stopCodexOAuthCallbackServer() {
        oauthCallbackServer?.stop()
        oauthCallbackServer = nil
    }

    private func codexOAuthMessage(for error: Error) -> String {
        if error is URLError {
            return localization.text("oauth.error.network")
        }

        if let keychainError = error as? KeychainCredentialStoreError {
            switch keychainError {
            case let .unexpectedStatus(status) where isLockedKeychainStatus(Int(status)):
                return localization.text("oauth.error.keychainUnavailable")
            case .unexpectedStatus, .invalidCredentialData:
                return localization.text("oauth.error.credentialStorageFailed")
            }
        }

        guard let oauthError = error as? CodexOAuthError else {
            return localization.text("oauth.error.authorizationFailed")
        }

        switch oauthError {
        case .stateMismatch:
            return localization.text("oauth.error.stateMismatch")
        case .missingAuthorizationCode, .invalidCallbackURL:
            return localization.text("oauth.error.invalidCallback")
        case let .callbackFailed(error, description):
            guard let reason = oauthReason(error: error, description: description) else {
                return localization.text("oauth.error.callbackFailed")
            }
            return String(format: localization.text("oauth.error.callbackFailedDetail"), reason)
        case let .tokenRequestFailed(statusCode, error, description):
            guard let reason = oauthReason(error: error, description: description) else {
                return String(format: localization.text("oauth.error.tokenExchangeFailedStatus"), statusCode)
            }
            return String(format: localization.text("oauth.error.tokenExchangeFailedDetail"), statusCode, reason)
        case .unsafeOAuthEndpoint:
            return localization.text("oauth.error.unsafeEndpoint")
        case .invalidTokenResponse:
            return localization.text("oauth.error.invalidTokenResponse")
        case let .credentialStorageFailed(statusCode):
            if let statusCode, isLockedKeychainStatus(statusCode) {
                return localization.text("oauth.error.keychainUnavailable")
            }
            guard let statusCode else {
                return localization.text("oauth.error.credentialStorageFailed")
            }
            return String(format: localization.text("oauth.error.credentialStorageFailedStatus"), statusCode)
        case .pkceGenerationFailed, .stateGenerationFailed, .invalidAuthorizationURL, .invalidStoredToken:
            return localization.text("oauth.error.authorizationFailed")
        }
    }

    private func oauthReason(error: String?, description: String?) -> String? {
        let preferred = description?.trimmingCharacters(in: .whitespacesAndNewlines)
        let fallback = error?.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let value = [preferred, fallback].compactMap({ $0 }).first(where: { !$0.isEmpty }) else {
            return nil
        }
        let singleLine = value
            .components(separatedBy: .whitespacesAndNewlines)
            .filter { !$0.isEmpty }
            .joined(separator: " ")
        return String(singleLine.prefix(240))
    }

    private func isLockedKeychainStatus(_ status: Int) -> Bool {
        status == Int(errSecAuthFailed)
            || status == Int(errSecInteractionNotAllowed)
            || status == Int(errSecNotAvailable)
    }

    private func isCredentialStorageError(_ error: Error) -> Bool {
        if error is KeychainCredentialStoreError {
            return true
        }
        guard let oauthError = error as? CodexOAuthError else {
            return false
        }
        if case .credentialStorageFailed = oauthError {
            return true
        }
        return false
    }

    private func oauthLogSummary(for error: Error) -> String {
        guard let oauthError = error as? CodexOAuthError else {
            return error is URLError ? "network_error" : "unexpected_error"
        }

        switch oauthError {
        case .callbackFailed:
            return "callback_failed"
        case let .tokenRequestFailed(statusCode, _, _):
            return "token_request_failed:http_\(statusCode)"
        case .stateMismatch:
            return "state_mismatch"
        case .missingAuthorizationCode:
            return "missing_authorization_code"
        case .invalidCallbackURL:
            return "invalid_callback_url"
        case .invalidTokenResponse:
            return "invalid_token_response"
        case let .credentialStorageFailed(statusCode):
            return "credential_storage_failed:osstatus_\(statusCode.map(String.init) ?? "unknown")"
        case .unsafeOAuthEndpoint:
            return "unsafe_oauth_endpoint"
        case .pkceGenerationFailed:
            return "pkce_generation_failed"
        case .stateGenerationFailed:
            return "state_generation_failed"
        case .invalidAuthorizationURL:
            return "invalid_authorization_url"
        case .invalidStoredToken:
            return "invalid_stored_token"
        }
    }

    func shouldAutomaticallyRefresh(now: Date) -> Bool {
        guard !isRefreshing else { return false }

        let scheduler = RefreshScheduler()
        return scheduler.shouldRefresh(lastRefresh: lastRefreshAt, now: now, reason: .automatic)
    }

    func startRateLimitMonitoring() {
        rateLimitMonitor.start(onStatusChanged: { [weak self] status in
            Task { @MainActor in
                guard let self else { return }
                self.codexEventMonitorStatus = status
            }
        }, onRateLimitsUpdated: { [weak self] in
            Task { @MainActor in
                self?.scheduleRateLimitEventRefresh()
            }
        })
    }

    func stopRateLimitMonitoring() {
        rateLimitMonitor.stop()
        codexEventMonitorStatus = .stopped
        rateLimitEventRefreshTask?.cancel()
        rateLimitEventRefreshTask = nil
    }

    private func scheduleRateLimitEventRefresh() {
        guard rateLimitEventRefreshTask == nil else { return }
        rateLimitEventRefreshTask = Task { @MainActor [weak self] in
            guard let self else { return }
            try? await Task.sleep(nanoseconds: 350_000_000)
            guard !Task.isCancelled else {
                rateLimitEventRefreshTask = nil
                return
            }
            while isRefreshing, !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 100_000_000)
            }
            if !Task.isCancelled {
                await reloadCodexOAuthConnectionStatus()
                await refresh(reason: .serverEvent)
            }
            rateLimitEventRefreshTask = nil
        }
    }

    func refreshAfterWake() {
        if widgetSnoozedUntil != nil { restoreFloatingWidgetIfNeeded() }
        rateLimitMonitor.stop()
        startRateLimitMonitoring()
        Task { await checkResetCreditAutomation() }
        scheduleRateLimitEventRefresh()
    }

    func refresh(reason: RefreshReason) async {
        guard !isRefreshing else { return }

        let activeStore = store
        let activeStoreGeneration = storeGeneration

        refreshRequestID += 1
        let activeRefreshID = refreshRequestID
        isRefreshing = true
        defer {
            if activeRefreshID == refreshRequestID { isRefreshing = false }
        }

        await activeStore.refreshAll(reason: reason)
        guard activeStoreGeneration == storeGeneration else { return }

        let refreshCompletedAt = Date()
        let refreshedSnapshots = await activeStore.snapshots
        if let codex = refreshedSnapshots.first(where: { $0.providerId == "codex-oauth" }),
           codex.status == .available, codex.source == .oauthAPI {
            let nextAccount = codex.accountID
            let changed = nextAccount != recoveryReminderAccount
            await updateRecoveryReminderAccount(nextAccount)
            guard storeGeneration == activeStoreGeneration + (changed ? 1 : 0),
                  recoveryReminderAccount == nextAccount else { return }
            if codex.status == .available, codex.isCached != true, !codex.isStale(now: refreshCompletedAt),
               nextAccount != nil, !isCodexOAuthCallbackInputVisible {
                connectionStatusRevision += 1
                codexOAuthStatus = .connected
                codexOAuthStatusMessage = nil
                if changed { codexOAuthLoginEmail = nil }
            }
        }
        if !isCodexOAuthCallbackInputVisible,
           let codex = refreshedSnapshots.first(where: { $0.providerId == "codex-oauth" }),
           codex.recoveryAction == .connect || codex.recoveryAction == .reconnect {
            codexOAuthStatus = codex.errors.contains("oauth.error.keychainUnavailable") ? .credentialStorageFailed : .notConnected
        }
        let knownManualResetExpirations = await quotaReminderStore.knownManualResetExpirations(
            now: refreshCompletedAt
        )
        snapshots = refreshedSnapshots.map {
            $0.providerId == "codex-oauth" && $0.accountID == recoveryReminderAccount && $0.accountID != nil
                ? $0.preservingKnownManualResetExpirations(
                    knownManualResetExpirations,
                    now: refreshCompletedAt
                )
                : $0
        }
        lastRefreshAt = refreshCompletedAt
        for snapshot in snapshots where snapshot.providerId == "codex-oauth" && snapshot.status == .available {
            guard snapshot.accountID == recoveryReminderAccount, snapshot.accountID != nil else { continue }
            if !snapshot.isStale(now: refreshCompletedAt) { lastSuccessfulRefreshAt = snapshot.refreshedAt }
            quotaHistorySamples = await quotaHistoryStore.record(snapshot)
            let reminderBatch = await quotaReminderStore.prepare(snapshot, account: recoveryReminderAccount)
            let deliveredEvents = await quotaNotificationService.deliver(
                reminderBatch.events,
                localization: localization,
                reminderStore: quotaReminderStore
            )
            await quotaReminderStore.commit(reminderBatch, deliveredEvents: deliveredEvents)
            reminderHistoryRecords = await quotaReminderStore.history()
            recoveryReminderRequest = await quotaReminderStore.recoveryRequest()
        }
        await reloadNotificationReadiness()
    }

    func nextEvents(now: Date) -> [ReadyCheckNextEvent] {
        let snapshot = snapshots.first { $0.providerId == "codex-oauth" && $0.accountID == recoveryReminderAccount }
        return ReadyCheckNextEvent.evaluate(snapshot: snapshot, automation: resetCreditStatus,
            records: currentResetCreditRecords, historyUnavailable: resetCreditHistoryUnavailable, now: now,
            latestCheckReason: resetCreditChecks.first?.reason)
    }

    var currentResetCreditRecords: [ResetCreditExecutionRecord] {
        resetCreditRecordsAccount == recoveryReminderAccount ? resetCreditRecords : []
    }

    func reloadResetCreditRecords() async {
        let account = recoveryReminderAccount
        do {
            var records = try await resetCreditAutomation.records(account: account)
            if let account {
                let dates = await quotaReminderStore.pastResetReminderExpirations(account: account, now: Date())
                records += dates.filter { expiry in !records.contains { $0.expiresAt == expiry } }.map {
                    ResetCreditExecutionRecord(id: "reminder-only:\($0.timeIntervalSince1970)", expiresAt: $0,
                        status: .unrecorded, updatedAt: $0, successNotificationPending: nil, observedOnly: true, reminderOnly: true)
                }
            }
            guard account == recoveryReminderAccount else { return }
            resetCreditRecordsAccount = account
            resetCreditRecords = records.sorted { $0.updatedAt > $1.updatedAt }
            resetCreditHistoryUnavailable = false
        } catch {
            guard account == recoveryReminderAccount else { return }
            resetCreditRecords = []
            resetCreditRecordsAccount = account
            resetCreditHistoryUnavailable = true
        }
        do {
            let checks = try await resetCreditAutomation.checks(account: account)
            guard account == recoveryReminderAccount else { return }
            resetCreditChecks = checks; resetCreditChecksUnavailable = false
        } catch { resetCreditChecks = []; resetCreditChecksUnavailable = true }
    }

    func navigateToMainPage(_ page: MainWindowPage) {
        mainNavigationRequest = UUID()
        settingsHasReturn = false
        settingsReturnToCatalog = false
        mainWindowPage = page
    }

    func openServiceSettings(_ target: ServiceSettingsTarget, section: MainSettingsSection = .reminders, fromCatalog: Bool = false) {
        if mainWindowPage != .settings || fromCatalog {
            serviceSettingsReturnPage = mainWindowPage
            settingsOriginService = selectedService
            settingsHasReturn = true
            settingsReturnToCatalog = fromCatalog
        }
        if fromCatalog { showServiceCatalog = false }
        tripoSelected = false
        claudeCodeConnectionSelected = false
        serviceSettingsTarget = target
        mainSettingsSection = section
        mainWindowPage = .settings
    }

    func refreshClaudeCodeLogin(force: Bool = true) async {
        guard await claudeCodeCLIConnection.refresh(force: force) else { return }
        claudeCodeCapsuleSource.refresh(account: claudeCodeCLIConnection.account)
    }

    func openClaudeCodeConnectionSettings() {
        openServiceSettings(.codex, section: .connection)
        claudeCodeConnectionSelected = true
        openMainWindowFromWidget()
    }

    var settingsReturnTitle: String {
        let zh = language == .zhCN
        if settingsReturnToCatalog { return zh ? "返回平台目录" : "Back to platforms" }
        if serviceSettingsReturnPage == .notifications { return zh ? "返回通知记录" : "Back to notification records" }
        let service = settingsOriginService.title
        let page = localization.text(serviceSettingsReturnPage.titleKey)
        return zh ? "返回 \(service) \(page)" : "Back to \(service) \(page)"
    }

    func closeServiceSettings() {
        guard settingsHasReturn else { return }
        selectedService = settingsOriginService
        mainWindowPage = serviceSettingsReturnPage
        showServiceCatalog = settingsReturnToCatalog
        settingsHasReturn = false
        settingsReturnToCatalog = false
    }

    func openResetCreditRules() {
        resetCreditDetailSelection = nil
        openServiceSettings(.codex)
        resetCreditRulesNavigationRequest = UUID()
    }

    func openNextEvent(_ event: ReadyCheckNextEvent) {
        switch event.action {
        case .connection: openServiceSettings(.codex, section: .connection)
        case .rules: openResetCreditRules()
        case .reset: mainWindowPage = .overview
        case .card(let expiry): mainWindowPage = .overview; resetCreditDetailSelection = .available(expiry)
        case .record(let id): mainWindowPage = .overview; resetCreditDetailSelection = .record(id)
        }
    }

    func quotaPace(now: Date) -> QuotaPace? {
        guard let snapshot = snapshots.first(where: { $0.providerId == "codex-oauth" }),
              snapshot.windows.contains(where: { $0.durationMinutes == 300 }) else { return nil }
        return QuotaPace.evaluate(snapshot: snapshot, samples: quotaHistorySamples,
            thresholdPercent: lowQuotaThreshold, now: now)
    }

    func reloadQuotaHistory() async {
        quotaHistorySamples = await quotaHistoryStore.load(accountID: recoveryReminderAccount)
        hasUnassignedLegacyHistory = await quotaHistoryStore.hasUnassignedLegacyHistory()
    }

    func reloadReminderHistory() async {
        if !loadedSavedAccountContext {
            loadedSavedAccountContext = true
            if recoveryReminderAccount == nil, codexOAuthStatus != .connected {
                recoveryReminderAccount = await quotaReminderStore.savedDetailsAccount()
            }
        }
        reminderHistoryRecords = await quotaReminderStore.history()
        recoveryReminderRequest = await quotaReminderStore.recoveryRequest()
        automaticRecoveryEnabled = await quotaReminderStore.automaticRecoveryEnabled()
        resetExpiryReminderEnabled = await quotaReminderStore.resetExpiryReminderEnabled()
        resetExpiryLeadHours = await quotaReminderStore.resetExpiryLeadHours()
        lowQuotaThreshold = await quotaReminderStore.lowQuotaThreshold()
        resetCreditStatus = await resetCreditAutomation.status(account: recoveryReminderAccount)
        await reloadResetCreditRecords()
        await reloadQuotaHistory()
    }

    private func updateRecoveryReminderAccount(_ account: String?) async {
        await quotaReminderStore.updateDetailsAccount(account)
        if let account { await quotaReminderStore.clearLowQuotaBaselineIfAccountChanged(account) }
        if recoveryReminderAccount != account {
            lastSuccessfulRefreshAt = nil
            snapshots = []
            quotaHistorySamples = []
            storeGeneration += 1
        }
        if recoveryReminderAccount != account {
            resetCreditRecords = []
            resetCreditChecks = []
            resetCreditRecordsAccount = nil
            resetCreditDetailSelection = nil
        }
        recoveryReminderAccount = account
        resetCreditStatus = await resetCreditAutomation.status(account: account)
        await reloadResetCreditRecords()
        await reloadQuotaHistory()
        if let request = await quotaReminderStore.recoveryRequest(), request.account != account {
            await cancelRecoveryReminder()
        }
    }

    func startConnectedServices() async {
        startDeepSeekMonitoring()
        muse.startMonitoring()
        tripo.start()
        await reloadCodexOAuthConnectionStatus()
        await refresh(reason: .openedPanel)
        startCodexMonitoring()
        startResetCreditAutomation()
    }

    func loadDeepSeekAlertRules() async {
        guard let id = deepSeek.connectionID else { deepSeekAlertRules = []; return }
        do {
            let rules = try await deepSeekAlertStore.rules(connectionID: id)
            guard deepSeek.connectionID == id else { return }
            deepSeekAlertRules = rules
            deepSeekAlertStorageError = false
        } catch { deepSeekAlertRules = []; deepSeekAlertStorageError = true }
    }

    func configureDeepSeekAlert(currency: String, threshold: Decimal, enabled: Bool) async {
        guard let id = deepSeek.connectionID else { return }
        do {
            try await deepSeekAlertStore.configure(connectionID: id, currency: currency, threshold: threshold, enabled: enabled)
            await loadDeepSeekAlertRules()
            if enabled {
                await requestNotificationAuthorizationIfNeeded()
                await deepSeek.refresh()
            }
        } catch { deepSeekAlertStorageError = true }
    }

    private func processDeepSeekAlerts(connectionID: UUID, snapshot: DeepSeekBalanceSnapshot) async {
        do {
            for balance in snapshot.balances {
                guard deepSeek.connectionID == connectionID else { return }
                if let alert = try await deepSeekAlertStore.evaluate(connectionID: connectionID, currency: balance.currency, total: balance.total) {
                    let result = await quotaNotificationService.deliverDeepSeekBalanceAlert(alert, localization: localization, alertStore: deepSeekAlertStore)
                    if result == .storageFailed { deepSeekAlertStorageError = true; return }
                }
            }
            await loadDeepSeekAlertRules()
        } catch { deepSeekAlertStorageError = true }
    }

    func refreshSelectedService() async {
        await refreshService(selectedService)
    }

    func refreshService(_ service: ServiceSettingsTarget) async {
        if service == .muse {
            await muse.refresh()
        } else if service == .deepSeek {
            await deepSeek.refresh()
        } else {
            await reloadCodexOAuthConnectionStatus()
            await refresh(reason: .manual)
        }
    }

    private func startCodexMonitoring() {
        guard codexMonitoringTask == nil else { return }
        codexMonitoringTask = Task { [weak self] in
            while !Task.isCancelled {
                let delay: TimeInterval
                if let self {
                    await self.refreshClaudeCodeLogin(force: false)
                    let now = Date()
                    if self.shouldAutomaticallyRefresh(now: now) {
                        await self.refresh(reason: .automatic)
                    }
                    let elapsed = self.lastRefreshAt.map { Date().timeIntervalSince($0) } ?? RefreshPolicy.default.interval
                    delay = max(1, RefreshPolicy.default.interval - elapsed)
                } else {
                    return
                }
                do { try await Task.sleep(for: .seconds(delay)) }
                catch { return }
            }
        }
    }

    func stopCodexMonitoring() {
        codexMonitoringTask?.cancel()
        codexMonitoringTask = nil
    }

    func startDeepSeekMonitoring() {
        guard deepSeekMonitoringTask == nil else { return }
        deepSeekMonitoringTask = Task { [weak self] in
            await self?.deepSeek.refresh()
            while !Task.isCancelled {
                do { try await Task.sleep(for: .seconds(RefreshPolicy.default.interval)) }
                catch { return }
                guard let self else { return }
                if self.deepSeek.isConnected { await self.deepSeek.refresh() }
            }
        }
    }

    func stopDeepSeekMonitoring() {
        deepSeekMonitoringTask?.cancel()
        deepSeekMonitoringTask = nil
    }

    func startResetCreditAutomation() {
        guard resetCreditTask == nil else { return }
        resetCreditTask = Task { [weak self] in
            while !Task.isCancelled {
                await self?.checkResetCreditAutomation()
                try? await Task.sleep(for: .seconds(60))
            }
        }
    }

    func stopResetCreditAutomation() { resetCreditTask?.cancel(); resetCreditTask = nil }

    func setResetCreditAutomationEnabled(_ enabled: Bool, confirmedAccount: String? = nil) async {
        guard !isUpdatingResetCreditAutomation, let account = recoveryReminderAccount,
              !enabled || (canEnableResetCredits && confirmedAccount == account) else { return }
        isUpdatingResetCreditAutomation = true
        defer { isUpdatingResetCreditAutomation = false }
        resetCreditSaveFailed = !(await resetCreditAutomation.setEnabled(enabled, account: account))
        resetCreditStatus = await resetCreditAutomation.status(account: recoveryReminderAccount)
        await reloadResetCreditRecords()
        // The confirmation authorizes this account; execution starts on the next background check.
        if enabled && !resetCreditSaveFailed { await requestNotificationAuthorizationIfNeeded() }
    }

    func checkResetCreditAutomation() async {
        guard !resetCreditCheckRunning, let account = recoveryReminderAccount else { return }
        resetCreditCheckRunning = true
        defer { resetCreditCheckRunning = false }
        resetCreditStatus = await resetCreditAutomation.status(account: account)
        await deliverResetCreditSuccessNotices(account: account)
        guard resetCreditStatus.enabled, canEnableResetCredits else {
            if resetCreditStatus.status == .storageFailed {
                _ = await resetCreditAutomation.recordCheck(.ledgerUnavailable, account: account)
            } else if resetCreditStatus.enabled {
                resetCreditStatus = ResetCreditAutomationStatus(enabled: true, status: .unavailable, updatedAt: nil)
                _ = await resetCreditAutomation.recordCheck(.credentialsUnavailable, account: account)
            }
            await reloadResetCreditRecords()
            if resetCreditStatus.enabled || resetCreditStatus.status == .storageFailed {
                await deliverResetCreditCheckWarning(account: account)
            }
            return
        }
        let generation = storeGeneration
        var token: CodexOAuthToken?
        do {
            token = try await CodexOAuthTokenStore(credentialStore: credentialStore).loadToken()
            if token == nil { throw CodexOAuthError.invalidStoredToken }
            if let current = token, current.expiresAt <= Date() {
                guard !isRefreshing else { return }
                // Reuse the existing serialized refresh/Keychain lifecycle, including its failure UI.
                await refresh(reason: .automatic)
                token = try await CodexOAuthTokenStore(credentialStore: credentialStore).loadToken()
            }
        } catch {
            resetCreditStatus = ResetCreditAutomationStatus(enabled: true, status: .unavailable, updatedAt: nil)
            _ = await resetCreditAutomation.recordCheck(.credentialsUnavailable, account: account)
            await reloadResetCreditRecords()
            await deliverResetCreditCheckWarning(account: account)
            return
        }
        guard generation == storeGeneration, account == recoveryReminderAccount, !Task.isCancelled else { return }
        let previousUpdate = resetCreditStatus.updatedAt
        let result = await resetCreditAutomation.tick(account: account, token: token, client: resetCreditClient, now: Date())
        guard generation == storeGeneration, account == recoveryReminderAccount else { return }
        resetCreditStatus = result
        await reloadResetCreditRecords()
        if result.updatedAt != previousUpdate, result.status == .reset || result.status == .alreadyRedeemed { scheduleRateLimitEventRefresh() }
        await deliverResetCreditSuccessNotices(account: account)
        await deliverResetCreditCheckWarning(account: account)
    }

    private func deliverResetCreditCheckWarning(account: String) async {
        guard recoveryReminderAccount == account else { return }
        quotaNotificationService.clearRecoveredResetCreditCheckWarnings(resetCreditChecks)
        guard let check = resetCreditChecks.first, check.reason != .checked, !check.warningSubmitted else { return }
        if await quotaNotificationService.deliverResetCreditCheckWarning(check, localization: localization),
           recoveryReminderAccount == account {
            _ = await resetCreditAutomation.acknowledgeCheckWarning(check.id, account: account)
            await reloadResetCreditRecords()
        }
    }

    private func deliverResetCreditSuccessNotices(account: String) async {
        let notices = await resetCreditAutomation.pendingSuccessNotices(account: account)
        for notice in notices {
            guard recoveryReminderAccount == account, !Task.isCancelled else { return }
            if await quotaNotificationService.deliverResetCreditSuccess(notice, localization: localization, reminderStore: quotaReminderStore) {
                _ = await resetCreditAutomation.acknowledgeSuccessNotice(notice.id, account: account)
            }
        }
        if !notices.isEmpty { await reloadReminderHistory() }
    }

    func setResetExpiryLeadHours(_ hours: [Int]) async {
        guard !isUpdatingResetExpiryReminder else { return }
        isUpdatingResetExpiryReminder = true
        defer { isUpdatingResetExpiryReminder = false }
        resetExpiryReminderSaveFailed = !(await quotaReminderStore.setResetExpiryLeadHours(hours))
        resetExpiryLeadHours = await quotaReminderStore.resetExpiryLeadHours()
    }

    func setResetExpiryReminderEnabled(_ enabled: Bool) async {
        guard !isUpdatingResetExpiryReminder else { return }
        isUpdatingResetExpiryReminder = true
        defer { isUpdatingResetExpiryReminder = false }
        resetExpiryReminderSaveFailed = !(await quotaReminderStore.setResetExpiryReminderEnabled(enabled))
        resetExpiryReminderEnabled = await quotaReminderStore.resetExpiryReminderEnabled()
        if enabled && !resetExpiryReminderSaveFailed { await requestNotificationAuthorizationIfNeeded() }
    }

    func setAutomaticRecoveryEnabled(_ enabled: Bool) async {
        guard !isUpdatingRecoveryReminder else { return }
        isUpdatingRecoveryReminder = true
        defer { isUpdatingRecoveryReminder = false }
        recoveryReminderSaveFailed = !(await quotaReminderStore.setAutomaticRecoveryEnabled(enabled))
        automaticRecoveryEnabled = await quotaReminderStore.automaticRecoveryEnabled()
        recoveryReminderRequest = await quotaReminderStore.recoveryRequest()
        if enabled && !recoveryReminderSaveFailed {
            await requestNotificationAuthorizationIfNeeded()
            await refresh(reason: .manual)
        }
    }

    func setLowQuotaThreshold(_ threshold: Int) async {
        guard !isUpdatingLowQuotaReminder else { return }
        isUpdatingLowQuotaReminder = true
        defer { isUpdatingLowQuotaReminder = false }
        lowQuotaReminderSaveFailed = !(await quotaReminderStore.setLowQuotaThreshold(threshold))
        lowQuotaThreshold = await quotaReminderStore.lowQuotaThreshold()
        if lowQuotaThreshold > 0 && !lowQuotaReminderSaveFailed {
            await requestNotificationAuthorizationIfNeeded()
            await refresh(reason: .manual)
        }
    }

    func recoveryStatusKey(now: Date) -> String {
        if !automaticRecoveryEnabled { return "recovery.off" }
        if codexOAuthStatus == .credentialStorageFailed { return "recovery.credentials" }
        if codexOAuthStatus != .connected { return "recovery.connect" }
        guard recoveryReminderAccount?.isEmpty == false,
              let snapshot = snapshots.first(where: { $0.providerId == "codex-oauth" }),
              snapshot.status == .available, !snapshot.isStale(now: now),
              !snapshot.windows.isEmpty,
              snapshot.windows.allSatisfy({ $0.confidence == .verified && $0.remainingRatio != nil })
        else { return "recovery.dataUnavailable" }
        if let request = recoveryReminderRequest {
            if reminderHistoryRecords.contains(where: { $0.id == "recovery:\(request.id)" && $0.status == .failed }) {
                return "recovery.deliveryFailed"
            }
            return "recovery.waiting"
        }
        return "recovery.monitoring"
    }

    func cancelRecoveryReminder() async {
        recoveryReminderSaveFailed = !(await quotaReminderStore.setRecoveryRequest(nil))
        recoveryReminderRequest = await quotaReminderStore.recoveryRequest()
    }

    private func normalizedEmail(_ email: String?) -> String? {
        let normalized = email?.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return normalized?.isEmpty == false ? normalized : nil
    }

    private func rebuildStoreIfConfigurationChanged(oldValue: Bool, newValue: Bool) {
        guard oldValue != newValue else { return }

        rebuildStore()
    }

    private func rebuildStore() {

        store = QuotaStore(
            registry: ProviderRegistry(
                configurations: providerConfigurations,
                credentialStore: credentialStore,
                codexAppServerClient: codexAppServerClient,
                codexQuotaClient: codexQuotaClient
            )
        )
        storeGeneration += 1
        refreshRequestID += 1
        isRefreshing = false
        snapshots = []
        lastSuccessfulRefreshAt = nil
        lastRefreshAt = nil
    }

    private static var defaultQuotaHistoryURL: URL {
        let applicationSupport = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support", isDirectory: true)
        return applicationSupport
            .appendingPathComponent("ReadyCheck", isDirectory: true)
            .appendingPathComponent("quota-history.json")
    }

    private static var defaultQuotaReminderURL: URL {
        defaultQuotaHistoryURL
            .deletingLastPathComponent()
            .appendingPathComponent("quota-reminders.json")
    }
}
