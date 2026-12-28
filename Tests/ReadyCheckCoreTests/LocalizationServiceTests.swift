import XCTest
@testable import ReadyCheckCore

final class LocalizationServiceTests: XCTestCase {
    func testEnglishAndChineseContainRequiredKeys() {
        let requiredKeys = [
            "recovery.automatic",
            "recovery.monitoring",
            "recovery.waiting",
            "recovery.off",
            "recovery.connect",
            "recovery.credentials",
            "recovery.dataUnavailable",
            "recovery.deliveryFailed",
            "recovery.automaticHelp",
            "recovery.blocked",
            "app.name",
            "action.refresh",
            "action.pinWidget",
            "action.hideWidget",
            "action.unpinWidget",
            "action.settings",
            "action.connect",
            "action.connectCodex",
            "action.disconnect",
            "action.completeAuthorization",
            "action.cancelAuthorization",
            "action.retryAuthorization",
            "action.remindLater",
            "action.closeWindow",
            "action.quit",
            "menu.file",
            "menu.view",
            "menu.fullscreen",
            "action.checkForUpdates",
            "action.viewUpdate",
            "action.downloadUpdate",
            "about.title",
            "release.highlights",
            "release.floating",
            "release.floatingDetail",
            "release.card",
            "release.cardDetail",
            "release.details",
            "release.detailsDetail",
            "release.polish",
            "release.polishDetail",
            "release.readNotes",
            "about.menuItem",
            "about.version",
            "about.safeRefresh",
            "about.source",
            "about.precision",
            "about.copyright",
            "settings.general",
            "settings.account",
            "settings.preferences",
            "settings.language",
            "settings.refresh",
            "settings.refreshHelp",
            "settings.updates",
            "settings.widget",
            "settings.widgetStyle",
            "widgetPresentation.bubble",
            "widgetPresentation.card",
            "widgetPresentation.modeHint",
            "widgetPreview.adaptive",
            "widgetPreview.adaptiveHelp",
            "quota.limit.rateLimitReached",
            "quota.limit.ownerCreditsDepleted",
            "quota.limit.memberCreditsDepleted",
            "quota.limit.ownerUsageLimitReached",
            "quota.limit.memberUsageLimitReached",
            "widgetStyle.minimal",
            "widgetStyle.detailed",
            "dashboard.subtitle",
            "usage.inspectedConsumptionFormat",
            "usage.consumptionRangeFormat",
            "usage.consumptionUnit",
            "orbital.trendCaption",
            "usage.barInterval.hour",
            "usage.barInterval.sixHours",
            "usage.barInterval.day",
            "dashboard.refreshCadence",
            "productBrief.title",
            "productBrief.summary",
            "productBrief.safeRefresh",
            "productBrief.keychain",
            "productBrief.surfaces",
            "settings.codex",
            "settings.quota",
            "settings.providers",
            "settings.providersHelp",
            "provider.mock",
            "provider.mock.detail",
            "provider.localCodex",
            "provider.localCodex.detail",
            "provider.codexOAuth",
            "provider.codexOAuth.detail",
            "quota.error.oauthRequired",
            "quota.error.endpointCalibrationRequired",
            "quota.error.unsafeEndpoint",
            "quota.error.tokenRefreshFailed",
            "quota.error.accountIdUnavailable",
            "quota.error.authorizationRejected",
            "quota.error.parserUnavailable",
            "quota.error.requestFailed",
            "oauth.status.notConnected",
            "oauth.status.waitingForCallback",
            "oauth.status.exchanging",
            "oauth.status.connected",
            "oauth.status.credentialStorageFailed",
            "settings.notchStatus",
            "settings.notchStatusHelp",
            "settings.notchStatusUnavailable",
            "notch.openMainWindow",
            "quota.currentSevenDayUnavailable",
            "oauth.status.failed",
            "oauth.account.connectedAs",
            "oauth.callback.placeholder",
            "oauth.callback.help",
            "oauth.callback.starting",
            "oauth.callback.listening",
            "oauth.callback.manualFallback",
            "oauth.step.openBrowser",
            "oauth.step.waitForCallback",
            "oauth.step.refreshAfterConnect",
            "oauth.error.missingSession",
            "oauth.error.stateMismatch",
            "oauth.error.invalidCallback",
            "oauth.error.callbackFailed",
            "oauth.error.callbackFailedDetail",
            "oauth.error.tokenExchangeFailed",
            "oauth.error.tokenExchangeFailedStatus",
            "oauth.error.tokenExchangeFailedDetail",
            "oauth.error.invalidTokenResponse",
            "oauth.error.credentialStorageFailed",
            "oauth.error.credentialStorageFailedStatus",
            "oauth.error.keychainUnavailable",
            "oauth.error.keychainLocked",
            "oauth.error.keychainService",
            "oauth.error.credentialInvalid",
            "oauth.error.network",
            "oauth.error.unsafeEndpoint",
            "oauth.error.authorizationFailed",
            "status.available",
            "status.estimated",
            "status.unavailable",
            "status.error",
            "status.needsCalibration",
            "status.live",
            "status.autoUpdate",
            "status.lastUpdated",
            "status.notUpdatedYet",
            "status.refreshing",
            "status.safeRefresh",
            "update.checking",
            "update.available",
            "update.bannerMessage",
            "update.upToDate",
            "update.failed",
            "empty.quota.title",
            "empty.quota.message",
            "empty.quota.codexMessage",
            "empty.quota.connectedMessage",
            "source.mock",
            "source.local",
            "source.usageAPI",
            "source.costAPI",
            "source.oauthAPI",
            "source.appServer",
            "source.manual",
            "confidence.verified",
            "confidence.estimated",
            "confidence.manual",
            "confidence.unknown",
            "quota.remaining",
            "quota.lowQuotaWarning",
            "quota.criticalQuotaWarning",
            "quota.exhaustedWarning",
            "quota.resetAt",
            "quota.account",
            "quota.plan",
            "quota.subscriptionRenewal",
            "quota.subscriptionLastRecorded",
            "quota.subscriptionDate",
            "quota.subscriptionCheckBilling",
            "quota.manualResetCount",
            "quota.manualResetExpires",
            "quota.codexCredits",
            "quota.creditsUnlimited",
            "quota.manualResetIndex",
            "quota.manualResetTimes",
            "quota.notProvided",
            "quota.dataSource",
            "quota.refreshedAt",
            "quota.validUntil",
            "quota.window.codex.5h",
            "quota.window.codex.7d",
            "quota.window.codex.primary",
            "quota.window.codex.secondary",
            "notification.resetExpiry.title",
            "notification.resetExpiry.body",
            "notification.creditsStarted.title",
            "notification.creditsStarted.body",
            "notification.history.title",
            "notification.history.subtitle",
            "notification.history.legacyResetTitle",
            "notification.history.delivered",
            "notification.history.withdrawn",
            "notification.history.withdrawalPending",
            "notification.history.failed",
            "notification.history.legacyUnknown",
            "notification.history.legacyExplanation",
            "notification.history.disclaimer",
            "notification.settings.ready",
            "notification.settings.temporary",
            "notification.settings.denied",
            "notification.settings.help",
            "notification.settings.open",
            "notification.test.action",
            "notification.test.delivered",
            "notification.test.failed",
            "notification.test.title",
            "notification.test.body",
            "quota.window.claude.monthly",
            "quota.window.openai.monthly"
        ]

        for language in AppLanguage.allCases {
            let service = LocalizationService(language: language)

            for key in requiredKeys {
                let text = service.text(key)
                XCTAssertFalse(text.isEmpty, "Missing text for \(key) in \(language.rawValue)")
                XCTAssertNotEqual(text, key, "Unexpected fallback for \(key) in \(language.rawValue)")
            }
        }
    }

    func testChineseRefreshText() {
        let service = LocalizationService(language: .zhCN)
        XCTAssertEqual(service.text("action.refresh"), "刷新")
    }

    func testEnglishRefreshText() {
        let service = LocalizationService(language: .enUS)
        XCTAssertEqual(service.text("action.refresh"), "Refresh")
    }

    func testChineseMetadataLabels() {
        let service = LocalizationService(language: .zhCN)

        XCTAssertEqual(service.text("source.mock"), "模拟")
        XCTAssertEqual(service.text("provider.mock"), "模拟数据")
        XCTAssertEqual(service.text("provider.localCodex"), "本地 Codex")
        XCTAssertEqual(service.text("provider.codexOAuth"), "ReadyCheck 登录")
        XCTAssertEqual(service.text("quota.error.oauthRequired"), "请先登录 ReadyCheck，再读取额度。")
        XCTAssertEqual(service.text("oauth.status.connected"), "已登录")
        XCTAssertEqual(service.text("oauth.error.stateMismatch"), "回调和本次登录不匹配，请重新连接。")
        XCTAssertEqual(service.text("source.usageAPI"), "用量 API")
        XCTAssertEqual(service.text("source.costAPI"), "费用 API")
        XCTAssertEqual(service.text("status.autoUpdate"), "自动刷新")
        XCTAssertEqual(service.text("confidence.estimated"), "估算")
        XCTAssertEqual(service.text("quota.remaining"), "剩余")
        XCTAssertEqual(service.text("quota.plan"), "套餐")
        XCTAssertEqual(service.text("quota.manualResetCount"), "主动重置次数")
        XCTAssertEqual(service.text("quota.codexCredits"), "Credits 余额")
        XCTAssertEqual(service.text("quota.creditsUnlimited"), "无限")
        XCTAssertEqual(service.text("quota.dataSource"), "来源")
        XCTAssertEqual(service.text("quota.validUntil"), "有效期")
        XCTAssertEqual(service.text("empty.quota.codexMessage"), "请先登录 ReadyCheck；浏览器授权完成后会自动返回并读取额度。")
    }
}
