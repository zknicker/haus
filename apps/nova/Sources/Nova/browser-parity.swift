import AppKit
import WebKit

extension Parity {
    private struct BrowserRequest: Decodable {
        let url, messageId, viewerId, cookie: String
    }

    struct BrowserReport: Encodable {
        let messageId, url: String
        let titles, back: [String]
        let forward: String
        let siteCookies: [String]
        let hausJarSiteCookies: Int
        let separateStore, hausSignedIn, persistent, sharedAcrossWindows: Bool
    }

    private enum Site {
        static let home = "Haus field notes"
        static let signIn = "Site sign in"
        static let signedIn = "Signed in as Ada Site"
    }

    static func browser(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(BrowserRequest.self, from: data)
        let client = surface.client
        guard let window = surface.window, let url = URL(string: request.url), client.viewerID == request.viewerId else {
            throw Failure(reason: "Expected the signed-in owner and a loopback page")
        }
        try await checkNewTab(url, in: surface, window: window)
        try openLink(request.messageId, url: url, in: surface)
        let browser = surface.scene.browser
        try await settlePage(browser, title: Site.home, in: surface)
        guard let page = browser.current, browser.pages.count == 1, page.url == url else {
            throw Failure(reason: "Expected one live page for the linked address")
        }
        guard let plus = surface.buttons.first(where: {
            let control = surface.scene.controls[$0.tag]
            return control.action == .newTab && control.value == 1
        }) else { throw Failure(reason: "Missing browser plus") }
        try hit(plus, in: surface)
        guard browser.pages.count == 2, surface.address.currentEditor() != nil,
            browser.current !== page, page.isHidden else { throw Failure(reason: "Missing second browser tab") }
        try press("Close New tab", in: surface)
        guard browser.current === page, !page.isHidden else { throw Failure(reason: "The previous site was lost") }
        let store = page.configuration.websiteDataStore
        guard store === Browser.profile, store !== WKWebsiteDataStore.default(),
            await store.httpCookieStore.allCookies().isEmpty
        else { throw Failure(reason: "The website profile must start empty and apart from Haus sign-in") }
        try press("Tab \(Site.home)", in: surface)
        guard surface.scene.webFocused, (window.firstResponder as? NSView)?.isDescendant(of: page) == true,
            surface.buttons.filter({ ["Back", "Forward"].contains($0.title) && !$0.isEnabled }).count == 2
        else { throw Failure(reason: "Selecting the page tab must focus the page with no web history yet") }
        try await act("document.getElementById('signin').click()", on: page)
        try await settlePage(browser, title: Site.signIn, in: surface)
        try await act("document.querySelector('form').requestSubmit()", on: page)
        try await settlePage(browser, title: Site.signedIn, in: surface)
        let cookies = await store.httpCookieStore.allCookies()
        let hausJar = (HTTPCookieStorage.shared.cookies ?? []).filter { $0.name == request.cookie }.count
        guard cookies.map(\.name) == [request.cookie], cookies.allSatisfy({ $0.isHTTPOnly && $0.path == url.path }),
            hausJar == 0
        else { throw Failure(reason: "The site session must live only in the website profile") }
        client.refresh()
        try await wait("Keep Haus signed in after the site sign-in") {
            client.connection == .live && !client.isReading && !client.readFailed
                && client.viewerID == request.viewerId && client.selected?.isAll == true
        }
        var back: [String] = []
        for title in [Site.signIn, Site.home] {
            try stepHistory("Back", in: surface)
            try await settlePage(browser, title: title, in: surface)
            back.append(title)
        }
        guard browser.current === page, !page.canGoBack, page.canGoForward, surface.scene.webFocused,
            surface.buttons.contains(where: { $0.title == "Back" && !$0.isEnabled })
        else { throw Failure(reason: "Back must step the page's own history and keep the web pane focused") }
        try stepHistory("Forward", in: surface)
        try await settlePage(browser, title: Site.signIn, in: surface)
        let shared = try await reuseSession(url.appending(path: "account"))
        try await snapshotPage(page, surface: surface, output: output)
        return BrowserReport(
            messageId: request.messageId, url: request.url, titles: [Site.home, Site.signIn, Site.signedIn], back: back,
            forward: page.title ?? "", siteCookies: cookies.map(\.name), hausJarSiteCookies: hausJar,
            separateStore: true, hausSignedIn: true, persistent: store.isPersistent, sharedAcrossWindows: shared)
    }

    private static func openLink(_ id: String, url: URL, in surface: Surface) throws {
        _ = try reveal(id, content: url.absoluteString, in: surface)
        let view = surface.transcript.view
        guard let window = surface.window,
            let (range, _) = surface.transcript.ranges.first(where: { $0.1.id == id }),
            let link = view.textStorage?.attribute(.link, at: range.location, effectiveRange: nil) as? URL,
            link.absoluteString == url.absoluteString
        else { throw Failure(reason: "Missing visible web link") }
        let rect = window.convertFromScreen(view.firstRect(forCharacterRange: range, actualRange: nil))
        let point = CGPoint(x: rect.midX, y: rect.midY)
        let index = view.characterIndexForInsertion(at: view.convert(point, from: nil))
        guard surface.hitTest(surface.superview?.convert(point, from: nil) ?? point) === view,
            NSLocationInRange(index, range),
            view.textStorage?.attribute(.link, at: index, effectiveRange: nil) as? URL == link
        else { throw Failure(reason: "Link is obscured or outside the message") }
        view.clicked(onLink: link, at: index)
    }

    /// Waits for the page and the native tab that names it to agree on the title.
    private static func checkNewTab(_ url: URL, in surface: Surface, window: NSWindow) async throws {
        try press("New tab", in: surface)
        let field = surface.scene.newTabPage.field
        guard let editor = field.currentEditor() as? NSTextView else { throw Failure(reason: "No address field") }
        editor.insertText(url.absoluteString, replacementRange: editor.selectedRange())
        editor.doCommand(by: #selector(NSResponder.insertNewline(_:)))
        try await wait("Visit the site in the original pane") {
            surface.scene.browser.pages.isEmpty && surface.buttons.contains { $0.title == "Tab " + Site.home }
        }
        try press("Back", in: surface)
        guard field.currentEditor() != nil, surface.buttons.contains(where: { $0.title == "Tab New tab" }) else {
            throw Failure(reason: "Back did not return to the address field")
        }
        try press("Forward", in: surface)
        try press("Close " + Site.home, in: surface)
        guard surface.client.selected?.isAll == true, window.firstResponder === surface.editor else {
            throw Failure(reason: "Close did not reveal the source chat")
        }
    }

    private static func settlePage(_ browser: Browser, title: String, in surface: Surface) async throws {
        try await wait("Load \(title) in the right pane") {
            guard let page = browser.current else { return false }
            return page.title == title && !page.isLoading && !page.failed && !page.isHiddenOrHasHiddenAncestor
                && surface.buttons.contains { $0.title == "Tab \(title)" }
        }
    }

    private static func act(_ script: String, on page: WKWebView) async throws {
        let result = try await page.callAsyncJavaScript(script + "; return true", contentWorld: .defaultClient)
        guard result as? Bool == true else { throw Failure(reason: "Page action failed: \(script)") }
    }

    /// Focuses a window history control as a click or Tab would, then presses it.
    private static func stepHistory(_ name: String, in surface: Surface) throws {
        guard let window = surface.window, let button = surface.buttons.first(where: { $0.title == name }),
            let cell = button.cell, cell.accessibilityRole() == .button, cell.accessibilityLabel() == name,
            cell.isAccessibilityEnabled(), window.makeFirstResponder(button)
        else { throw Failure(reason: "\(name) is not an enabled, labeled button") }
        surface.trackPaneFocus()
        guard surface.scene.webFocused else { throw Failure(reason: "\(name) took focus away from the web pane") }
        try hit(button, in: surface)
    }

    /// Another window's browser must see the same website sign-in.
    private static func reuseSession(_ account: URL) async throws -> Bool {
        let other = Browser()
        other.open(account)
        defer { other.close(0) }
        try await wait("Reuse the website sign-in in another window") {
            other.current?.title == Site.signedIn && other.current?.isLoading == false
        }
        return other.current?.configuration.websiteDataStore === Browser.profile
    }

    private static func snapshotPage(_ page: WKWebView, surface: Surface, output: URL) async throws {
        let image = try await page.takeSnapshot(configuration: nil)
        let overlay = NSImageView(frame: page.frame)
        overlay.image = image
        overlay.imageScaling = .scaleAxesIndependently
        let png = try surface.renderer.snapshot(
            surface.scene, time: surface.time,
            overlays: [surface.transcript.scroll, surface.editorScroll, surface.addressBar, overlay])
        try png.write(to: output.appendingPathComponent("nova.png"))
    }
}
