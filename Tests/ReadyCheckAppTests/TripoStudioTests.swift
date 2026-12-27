import WebKit
import XCTest
@testable import ReadyCheckApp

@MainActor
final class TripoStudioTests: XCTestCase {
    func testVisibleStudioCreditsOnly() async throws {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        let view = WKWebView(frame: NSRect(x:0,y:0,width:1000,height:700),configuration:config)
        let file = try XCTUnwrap(ReadyCheckResources.url(forResource:"TripoStudio",withExtension:"js"))
        let source = try String(contentsOf:file,encoding:.utf8)
        view.loadHTMLString("<html><body></body></html>",baseURL:nil)
        let deadline = Date().addingTimeInterval(10)
        while view.isLoading && Date()<deadline { try await Task.sleep(for:.milliseconds(20)) }
        let world = WKContentWorld.world(name:"testStudio")
        let denied = try await view.callAsyncJavaScript("return "+source, arguments:[:],in:nil,contentWorld:world)
        XCTAssertNil(denied as? [String:Any])
        let fixture = source.replacingOccurrences(of:"location.origin", with:"'https://studio.tripo3d.ai'")
        let cases:[(String,Double?)]=[
            ("<header><button>1,250 credits</button></header>",1250),
            ("<header><span class='credit-balance'>0</span></header>",0),
            ("<button>剩余积分 12.50</button>",12.5),
            ("<button>Sign in</button><header><span>200 credits</span></header>",nil),
            ("<header><span>50 credits</span><span>10 credits</span></header>",nil),
            ("<header><button>200 credits / month</button></header>",nil),
            ("<div hidden data-testid='credits'>1000</div>",nil),
            ("<article><button>100 credits</button></article>",nil)
        ]
        for (html,expected) in cases {
            let raw = try await view.callAsyncJavaScript("document.body.innerHTML=html;return "+fixture,
                arguments:["html":html],in:nil,contentWorld:world)
            XCTAssertEqual((raw as? [String:Any])?["value"] as? Double,expected,html)
        }
    }

    func testDisconnectedAndHiddenSettings() async throws {
        let name = UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName:name))
        defer { defaults.removePersistentDomain(forName:name) }
        let source = TripoConnection(defaults:defaults)
        source.start()
        XCTAssertFalse(source.enabled)
        XCTAssertNil(source.reading(Date()))
        source.show = false
        XCTAssertFalse(TripoConnection(defaults:defaults).show)
    }
}
