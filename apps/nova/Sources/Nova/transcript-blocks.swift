import AppKit
import HausKit
import NovaClient
import WebKit

extension NSAttributedString.Key {
    static let agentBlock = NSAttributedString.Key("haus.agentBlock")
}

/// One visual, page fence or Decision answer held in transcript text by a placeholder line.
final class AgentBlock: NSObject {
    enum Kind: Equatable {
        case visual(html: String, title: String?), page(PageFence)
        case decision(id: String, chatID: String, question: String)
    }
    let key: String
    let kind: Kind
    let authorAgentID: String?

    init(key: String, kind: Kind, authorAgentID: String?) {
        self.key = key
        self.kind = kind
        self.authorAgentID = authorAgentID
    }
}

/// Owns the live views for inline visuals and page cards, keyed so a relayout never reloads a frame.
@MainActor final class TranscriptBlocks: NSObject, WKNavigationDelegate {
    static let cardHeight: CGFloat = 56
    static let gap: CGFloat = 8
    private(set) var visuals: [String: VisualFrame] = [:]
    private(set) var cards: [String: PageCard] = [:]
    private(set) var answers: [String: DecisionAnswerButton] = [:]
    private var heights: [String: CGFloat] = [:]
    private var dirty = false
    private var loading: Task<Void, Never>?
    private lazy var relay = SizeRelay(owner: self)
    weak var transcript: Transcript?

    func height(_ block: AgentBlock) -> CGFloat {
        if case .page = block.kind { return Self.cardHeight }
        if case .decision = block.kind { return DecisionAnswerButton.height }
        return heights[block.key] ?? AgentHtmlDocument.heights.fallback
    }

    func reportedHeight(_ key: String) -> CGFloat? { heights[key] }
    var isOpening: Bool { loading != nil }

    func takeDirty() -> Bool { defer { dirty = false }; return dirty }

    /// Widens an Agent bubble that holds blocks to the prose measure and down past its last block.
    func widen(_ range: NSRange, bubble: inout CGRect, in transcript: Transcript) {
        guard let storage = transcript.view.textStorage, NSMaxRange(range) <= storage.length else { return }
        storage.enumerateAttribute(.agentBlock, in: range) { value, location, _ in
            guard let block = value as? AgentBlock else { return }
            bubble.size.width = max(bubble.width, measure(transcript) + 2 * KitMetrics.bubbleX)
            let top = lineTop(location.location, in: transcript)
            bubble.size.height = max(bubble.height, top + height(block) + Self.gap + KitMetrics.bubbleY - bubble.minY)
        }
    }

    func place(in transcript: Transcript) {
        self.transcript = transcript
        guard let storage = transcript.view.textStorage, let surface = transcript.surface else { return }
        let palette = Palette(surface.scene)
        let light = surface.scene.light != 0
        var live: Set<String> = []
        storage.enumerateAttribute(.agentBlock, in: NSRange(location: 0, length: storage.length)) { value, range, _ in
            guard let block = value as? AgentBlock,
                let row = transcript.rows.first(where: { NSLocationInRange(range.location, $0.range) }) else { return }
            live.insert(block.key)
            let x = row.box.minX + KitMetrics.bubbleX
            let width = max(80, row.box.width - 2 * KitMetrics.bubbleX)
            let frame = CGRect(x: x, y: lineTop(range.location, in: transcript), width: width, height: height(block))
            switch block.kind {
            case .visual(let html, let title):
                let view = visuals[block.key] ?? makeVisual(block.key, title: title)
                view.show(AgentHtmlDocument.visual(html, palette: palette, light: light))
                view.frame = frame
                if view.superview !== transcript.view { transcript.view.addSubview(view) }
            case .page(let page):
                let card = cards[block.key] ?? makeCard(block, page: page)
                card.palette = palette
                card.frame = CGRect(origin: frame.origin, size: .init(width: min(width, 360), height: frame.height))
                if card.superview !== transcript.view { transcript.view.addSubview(card) }
            case .decision(let id, let chatID, let question):
                let button = answers[block.key] ?? makeAnswer(block.key, id: id, chatID: chatID, question: question)
                button.frame = CGRect(origin: frame.origin, size: .init(width: min(width, ceil(button.fittingSize.width)), height: frame.height))
                if button.superview !== transcript.view { transcript.view.addSubview(button) }
            }
        }
        for (key, button) in answers where !live.contains(key) {
            button.removeFromSuperview()
            answers[key] = nil
        }
        for (key, view) in visuals where !live.contains(key) {
            view.removeFromSuperview()
            visuals[key] = nil
        }
        for (key, card) in cards where !live.contains(key) {
            card.removeFromSuperview()
            cards[key] = nil
        }
    }

    func card(for page: PageFence) -> PageCard? { cards.values.first { $0.page == page } }

    @objc func openCard(_ card: PageCard) {
        guard let surface = transcript?.surface else { return }
        let page = card.page
        let author = card.authorAgentID
        let client = surface.client
        guard let serverID = client.server?.id else { return }
        loading?.cancel()
        loading = Task { [weak self, weak surface] in
            let result: DrivePage
            do { result = try await client.drivePage(page, authorAgentID: author) }
            catch { result = Task.isCancelled ? .unreadable("") : .unreadable("This page could not be loaded.") }
            guard !Task.isCancelled, let surface, client.server?.id == serverID else { return }
            let palette = Palette(surface.scene)
            let light = surface.scene.light != 0
            let html: String
            var address = page.path
            switch result {
            case .ready(let path, _, let text):
                html = AgentHtmlDocument.page(text, palette: palette, light: light)
                address = "Drive/" + path
            case .missing: html = AgentHtmlDocument.notice("This page was moved or deleted.", palette: palette, light: light)
            case .unreadable(let reason): html = AgentHtmlDocument.notice(reason, palette: palette, light: light)
            }
            surface.scene.browser.openDocument(key: serverID + "/" + address + "@" + (page.revision ?? "live"),
                name: page.fileName, address: address, html: html)
            surface.focusPage()
            self?.loading = nil
        }
    }

    /// Opens the Inbox's answer panel over this chat. Focus returns here on Escape and the
    /// composer keeps its draft; the panel itself refuses a chat the reader has since left.
    @objc func answer(_ sender: DecisionAnswerButton) {
        guard let surface = transcript?.surface, sender.window != nil, !sender.isHiddenOrHasHiddenAncestor,
            surface.client.chatID == sender.chatID else { return }
        surface.openDecision(id: sender.decisionID, from: .chat(sender.chatID), opener: sender)
    }

    func receive(height raw: Any, from webView: WKWebView?) {
        guard let frame = webView as? VisualFrame, let value = (raw as? NSNumber)?.doubleValue,
            let height = AgentHtmlDocument.clamp(value), abs((heights[frame.key] ?? 0) - height) >= 1 else { return }
        heights[frame.key] = height
        dirty = true
        transcript?.surface?.refresh()
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        let initial = action.request.url?.absoluteString == "about:blank" && action.targetFrame?.isMainFrame == true
        return initial && [.other, .reload].contains(action.navigationType) ? .allow : .cancel
    }

    private func makeVisual(_ key: String, title: String?) -> VisualFrame {
        let config = AgentHtmlDocument.configuration(scripts: true)
        config.userContentController.add(relay, name: AgentHtmlDocument.sizeMessage)
        let view = VisualFrame(frame: .zero, configuration: config)
        view.key = key
        view.identifier = .init("visual/" + key)
        view.navigationDelegate = self
        view.setValue(false, forKey: "drawsBackground")
        view.setAccessibilityLabel(title ?? "Visual")
        visuals[key] = view
        return view
    }

    private func makeCard(_ block: AgentBlock, page: PageFence) -> PageCard {
        let card = PageCard(page: page, authorAgentID: block.authorAgentID)
        card.identifier = .init("page/" + block.key)
        card.target = self
        card.action = #selector(openCard)
        cards[block.key] = card
        return card
    }

    private func makeAnswer(_ key: String, id: String, chatID: String, question: String) -> DecisionAnswerButton {
        let button = DecisionAnswerButton(decisionID: id, chatID: chatID, question: question)
        button.target = self
        button.action = #selector(answer)
        answers[key] = button
        return button
    }

    private func measure(_ transcript: Transcript) -> CGFloat {
        min(588, floor((transcript.view.bounds.width - 16) * 0.75)) - 2 * KitMetrics.bubbleX
    }

    private func lineTop(_ location: Int, in transcript: Transcript) -> CGFloat {
        guard let layout = transcript.view.layoutManager else { return 0 }
        let glyph = layout.glyphIndexForCharacter(at: location)
        return layout.lineFragmentUsedRect(forGlyphAt: glyph, effectiveRange: nil).minY
            + transcript.view.textContainerOrigin.y + Self.gap / 2
    }
}

/// Breaks the WebKit handler retain cycle: the content controller holds this, not the transcript.
@MainActor private final class SizeRelay: NSObject, WKScriptMessageHandler {
    weak var owner: TranscriptBlocks?
    init(owner: TranscriptBlocks) { self.owner = owner }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        owner?.receive(height: message.body, from: message.webView)
    }
}

/// An inline visual: transparent, sized by its own report, and scrolling with the transcript.
final class VisualFrame: WKWebView {
    var key = ""
    private var loaded: String?

    func show(_ document: String) {
        guard document != loaded else { return }
        loaded = document
        loadHTMLString(document, baseURL: nil)
    }

    override func scrollWheel(with event: NSEvent) { nextResponder?.scrollWheel(with: event) }
}
