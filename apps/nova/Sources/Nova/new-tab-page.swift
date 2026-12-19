import AppKit
import HausKit
import NovaClient

/// The new tab page in the left pane: a toolbar with the address field and, once an address is
/// committed, one live web view for that tab. The tab stays `.newTab`; its website history lives
/// only in its view and ends with the tab. The view uses the side browser's policy, not its list.
@MainActor final class NewTabPage: NSObject {
    private static let barHeight: CGFloat = 40
    private let browser: Browser
    private let address = AddressBar()
    var field: BrowserAddress { address.input }
    var overlays: [NSView] { [address, rule] }
    private let rule = NSBox()
    private var webs: [UUID: Browser.Page] = [:]
    /// Tabs whose web view is shown instead of the start page.
    private var showing: Set<UUID> = []
    private(set) var shown: UUID?

    init(browser: Browser) {
        self.browser = browser
        super.init()
        field.visit = { [weak self] url in
            guard let self, let id = shown else { return }
            let web = webs[id] ?? browser.makePage()
            webs[id] = web
            showing.insert(id)
            web.load(URLRequest(url: url))
            browser.changed()
            field.window?.makeFirstResponder(web)
        }
        rule.boxType = .separator
    }

    /// Projects the current tab onto `frame`, the main pane's page bounds in the flipped host.
    /// Pass nil while the pane is covered or absent. Native views go below `anchor`, so overlays
    /// added after it stay on top. Drops views of tabs no longer open.
    func align(in host: NSView, below anchor: NSView, frame: NSRect?, tabs: Tabs) {
        let open = Set(tabs.pages.map(\.id))
        for (id, web) in webs where !open.contains(id) {
            browser.discard(web)
            webs[id] = nil
            showing.remove(id)
        }
        let current = tabs.current.flatMap { $0.destination == .newTab ? $0.id : nil }
        if current != shown, field.currentEditor() != nil { host.window?.makeFirstResponder(host) }
        shown = frame == nil ? nil : current
        address.isHidden = shown == nil
        rule.isHidden = shown == nil
        for (id, web) in webs { web.isHidden = id != shown || !showing.contains(id) }
        guard let frame, let id = shown else { return }
        if address.superview !== host {
            host.addSubview(address, positioned: .below, relativeTo: anchor)
            host.addSubview(rule, positioned: .below, relativeTo: anchor)
        }
        let bar = Self.barHeight
        address.frame = NSRect(x: frame.minX + 7.5, y: frame.minY + (bar - 30) / 2, width: max(0, frame.width - 15), height: 30)
        rule.frame = NSRect(x: frame.minX, y: frame.minY + bar - 1, width: frame.width, height: 1)
        if let web = webs[id], showing.contains(id) {
            if web.superview !== host { host.addSubview(web, positioned: .below, relativeTo: address) }
            web.frame = NSRect(x: frame.minX, y: frame.minY + bar, width: frame.width, height: max(0, frame.height - bar))
        }
        field.update(showing.contains(id) ? webs[id]?.url : nil, id: id)
    }

    /// Focus for a newly shown page: its website, else the address field.
    func focus() {
        guard let id = shown else { return }
        if let web = webs[id], showing.contains(id) { field.window?.makeFirstResponder(web) } else { focusAddress() }
    }

    /// Command-L: show the full address, selected.
    func focusAddress() {
        if shown != nil { field.focus() }
    }

    func label(for id: UUID) -> String { showing.contains(id) ? webs[id]?.label ?? "New tab" : "New tab" }

    func canBack(_ id: UUID) -> Bool { showing.contains(id) }

    func canForward(_ id: UUID) -> Bool {
        guard let web = webs[id] else { return false }
        return showing.contains(id) ? web.canGoForward : web.url != nil
    }

    /// Steps the website first, then between the website and the start page.
    /// Returns false when the tab's own history should take the step.
    func step(back: Bool, tab id: UUID) -> Bool {
        guard let web = webs[id] else { return false }
        if back {
            guard showing.contains(id) else { return false }
            if web.canGoBack { web.goBack() } else { showing.remove(id) }
        } else if showing.contains(id) {
            guard web.canGoForward else { return false }
            web.goForward()
        } else {
            guard web.url != nil else { return false }
            showing.insert(id)
        }
        browser.changed()
        return true
    }

    /// Reloads or stops the shown website. Returns false on the start page.
    func reload() -> Bool {
        guard let id = shown, let web = webs[id], showing.contains(id) else { return false }
        if web.isLoading { web.stopLoading() } else { web.reload() }
        return true
    }
}
