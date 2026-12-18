import HausKit
import WebKit

@MainActor final class Browser: NSObject, WKNavigationDelegate, WKUIDelegate {
    final class Page: WKWebView {
        let pageID = UUID()
        var observations: [NSKeyValueObservation] = []
        var failed = false
        var requestedURL: URL?
        /// A Drive page rendered from text: its key, tab name and address. Never a web navigation.
        var document: (key: String, name: String, address: String)?
        var address: String? { document?.address ?? url?.absoluteString }
        var label: String {
            if let document { return document.name }
            if let title, !title.isEmpty { return title }
            return url?.host ?? "Web page"
        }
    }

    private(set) var pages: [Page] = []
    private(set) var active = 0
    var current: Page? { pages.isEmpty ? nil : pages[active] }
    var changed: () -> Void = {}

    // One website profile across windows. The Haus transport never uses it.
    static let profile: WKWebsiteDataStore =
        CommandLine.arguments.contains("--parity")
        ? .nonPersistent()
        : WKWebsiteDataStore(forIdentifier: UUID(uuidString: "8D1A66FC-57B3-4C1E-8B30-15881AA6C02A")!)

    func open(_ url: URL) {
        guard url.isWebLink else { return }
        if let existing = pages.firstIndex(where: { $0.url == url }) { return select(existing) }
        let config = WKWebViewConfiguration()
        config.websiteDataStore = Self.profile
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        let page = Page(frame: .zero, configuration: config)
        page.navigationDelegate = self
        page.uiDelegate = self
        func track<T>(_ key: KeyPath<Page, T>) {
            page.observations.append(
                page.observe(key) { [weak self] _, _ in
                    Task { @MainActor in self?.changed() }
                })
        }
        track(\.title)
        track(\.url)
        track(\.isLoading)
        track(\.canGoBack)
        track(\.canGoForward)
        if !pages.isEmpty { active += 1 }
        pages.insert(page, at: active)
        changed()
        page.load(URLRequest(url: url))
    }

    /// Opens Agent HTML beside the chat in its own opaque-origin view, or selects the open copy.
    @discardableResult func openDocument(key: String, name: String, address: String, html: String) -> Page {
        if let existing = pages.firstIndex(where: { $0.document?.key == key }) {
            let page = pages[existing]
            page.document = (key, name, address)
            select(existing)
            page.loadHTMLString(html, baseURL: nil)
            return page
        }
        let page = Page(frame: .zero, configuration: AgentHtmlDocument.configuration(scripts: true))
        page.document = (key, name, address)
        page.navigationDelegate = self
        page.uiDelegate = self
        page.setAccessibilityLabel(name)
        page.observations.append(page.observe(\.isLoading) { [weak self] _, _ in
            Task { @MainActor in self?.changed() }
        })
        if !pages.isEmpty { active += 1 }
        pages.insert(page, at: active)
        changed()
        page.loadHTMLString(html, baseURL: nil)
        return page
    }

    func select(_ index: Int) {
        guard pages.indices.contains(index) else { return }
        active = index
        changed()
    }

    func close(_ index: Int) {
        guard pages.indices.contains(index) else { return }
        let page = pages.remove(at: index)
        page.observations.removeAll()
        page.navigationDelegate = nil
        page.uiDelegate = nil
        page.stopLoading()
        page.removeFromSuperview()
        if active > 0, index < active || active == pages.count { active -= 1 }
        changed()
    }

    func reload() {
        guard let page = current else { return }
        if page.isLoading {
            page.stopLoading()
        } else if page.failed, let url = page.requestedURL {
            page.load(URLRequest(url: url))
        } else {
            page.reload()
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async
        -> WKNavigationActionPolicy
    {
        if (webView as? Page)?.document != nil {
            let initial = action.request.url?.absoluteString == "about:blank"
                && [.other, .reload].contains(action.navigationType)
            return initial && action.targetFrame?.isMainFrame == true ? .allow : .cancel
        }
        guard let url = action.request.url, url.isWebLink, !action.shouldPerformDownload else {
            return .cancel
        }
        if action.targetFrame == nil {
            if action.navigationType == .linkActivated { open(url) }
            return .cancel
        }
        if action.targetFrame?.isMainFrame == true { (webView as? Page)?.requestedURL = url }
        return .allow
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse) async
        -> WKNavigationResponsePolicy
    {
        let info = response.response as? HTTPURLResponse
        let attachment =
            info?.value(forHTTPHeaderField: "Content-Disposition")?.lowercased().hasPrefix("attachment")
            == true
        return response.canShowMIMEType && !attachment ? .allow : .cancel
    }

    func webView(
        _ webView: WKWebView, decideMediaCapturePermissionsFor origin: WKSecurityOrigin,
        initiatedBy frame: WKFrameInfo, type: WKMediaCaptureType
    ) async -> WKPermissionDecision { .deny }

    @available(macOS 27.0, *)
    func webView(
        _ webView: WKWebView, requestGeolocationPermissionFor origin: WKSecurityOrigin,
        initiatedBy frame: WKFrameInfo
    ) async -> WKPermissionDecision { .deny }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        (webView as? Page)?.failed = false
        changed()
    }

    func webView(
        _ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error
    ) {
        webViewFailed(webView, error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        webViewFailed(webView, error)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        (webView as? Page)?.failed = true
        changed()
    }

    private func webViewFailed(_ webView: WKWebView, _ error: Error) {
        if (error as? URLError)?.code != .cancelled { (webView as? Page)?.failed = true }
        changed()
    }
}
