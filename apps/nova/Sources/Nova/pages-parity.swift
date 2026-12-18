import AppKit
import NovaClient
import WebKit

extension Parity {
    private struct PagesRequest: Decodable {
        let messageID, prose, visualTitle, visualText, pageTitle, pageDetail, fileName, pageHeading, pageText: String
    }

    struct PagesReport: Encodable {
        struct Frame: Encodable {
            let label: String
            let text: String
            let policy: String
            let origin: String
        }
        let messageID: String
        let prose: String
        let fenceTextHidden: Bool
        let visual: Frame
        let visualHeight: Double
        let cardLabel: String
        let cardHelp: String
        let cardRole: String
        let cardKeyView: Bool
        let viewer: Frame
        let tab: String
        let address: String
        let keyboardOpened: Bool
        let viewerFocused: Bool
        let besideChat: Bool
        let pointerReused: Bool
        let closedToComposer: Bool
    }

    static func pages(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(PagesRequest.self, from: data)
        let id = request.messageID
        let blocks = surface.transcript.blocks
        let browser = surface.scene.browser
        guard let window = surface.window, browser.current == nil else { throw Failure(reason: "Expected an empty viewer") }
        try await wait("Show the Agent message") { surface.transcript.rows.contains { $0.message.id == id } }
        let displayed = { () -> String in
            guard let row = surface.transcript.rows.first(where: { $0.message.id == id }) else { return "" }
            return (surface.transcript.view.string as NSString).substring(with: row.range)
        }
        _ = try reveal(id, content: displayed(), in: surface)
        let prose = displayed().replacingOccurrences(of: "\u{200b}", with: "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard let visual = blocks.visuals.values.first(where: { $0.key.hasPrefix(id + "/") }) else {
            throw Failure(reason: "The visual fence has no inline frame")
        }
        try await wait("Load and measure the inline visual") {
            !visual.isLoading && blocks.reportedHeight(visual.key) != nil
                && abs(visual.frame.height - (blocks.reportedHeight(visual.key) ?? 0)) < 1
        }
        _ = try reveal(id, content: displayed(), in: surface)
        let view = surface.transcript.view
        let center = CGPoint(x: visual.frame.midX, y: visual.frame.midY)
        guard view.visibleRect.contains(visual.frame), !visual.isHiddenOrHasHiddenAncestor,
            surface.hitTest(view.convert(center, to: surface.superview))?.isDescendant(of: visual) == true
        else { throw Failure(reason: "The inline visual is hidden or covered") }
        let visualFrame = try await inspect(visual, label: visual.accessibilityLabel() ?? "")
        guard visualFrame.text.contains(request.visualText) else { throw Failure(reason: "The visual body did not render") }

        guard let card = blocks.cards.values.first(where: { $0.identifier?.rawValue.hasPrefix("page/" + id + "/") == true }),
            card.page.displayTitle == request.pageTitle else { throw Failure(reason: "The page fence has no card") }
        guard window.makeFirstResponder(card), window.firstResponder === card else {
            throw Failure(reason: "The page card cannot take keyboard focus")
        }
        try chatKey(card, 36)
        try await wait("Open the page in the Drive viewer") {
            browser.current?.document != nil && browser.current?.isLoading == false
        }
        guard let page = browser.current, browser.pages.count == 1 else { throw Failure(reason: "Expected one viewer page") }
        try await wait("Focus the viewer") { window.firstResponder.map { ($0 as? NSView)?.isDescendant(of: page) == true } == true }
        let viewerFocused = surface.scene.webFocused
        let viewer = try await inspect(page, label: page.label)
        guard viewer.text.contains(request.pageText), viewer.text.contains(request.pageHeading) else {
            throw Failure(reason: "The Drive page did not render")
        }
        let besideChat = !page.isHidden && page.frame.width > 200 && page.frame.minX >= surface.transcript.scroll.frame.maxX - 1
        try await captureBlocks(surface, visual: visual, page: page, to: output.appendingPathComponent("nova.png"))

        _ = try reveal(id, content: displayed(), in: surface)
        try hit(card, in: surface)
        guard blocks.isOpening else { throw Failure(reason: "Clicking the card did not open its page") }
        try await wait("Reuse the open page") { !blocks.isOpening && browser.current === page && browser.pages.count == 1 }
        surface.closePage(browser.active)
        let closed = browser.pages.isEmpty && window.firstResponder === surface.editor
        return PagesReport(
            messageID: id, prose: prose, fenceTextHidden: !displayed().contains("```"), visual: visualFrame,
            visualHeight: Double(visual.frame.height), cardLabel: card.accessibilityLabel() ?? "",
            cardHelp: card.accessibilityHelp() ?? "", cardRole: card.accessibilityRole()?.rawValue ?? "",
            cardKeyView: card.canBecomeKeyView, viewer: viewer, tab: page.label, address: page.address ?? "",
            keyboardOpened: true, viewerFocused: viewerFocused, besideChat: besideChat, pointerReused: true,
            closedToComposer: closed)
    }

    private static func inspect(_ web: WKWebView, label: String) async throws -> PagesReport.Frame {
        let script = """
        JSON.stringify({ text: document.body ? document.body.innerText : '', origin: String(window.origin),
          policy: (document.querySelector('meta[http-equiv="Content-Security-Policy"]') || {}).content || '' })
        """
        guard let json = try await web.evaluateJavaScript(script) as? String,
            let fields = try JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: String] else {
            throw Failure(reason: "Could not read the sandboxed frame")
        }
        return .init(label: label, text: fields["text"] ?? "", policy: fields["policy"] ?? "", origin: fields["origin"] ?? "")
    }

    private static func captureBlocks(_ surface: Surface, visual: WKWebView, page: WKWebView, to url: URL) async throws {
        var overlays: [NSView] = [surface.transcript.scroll, surface.editorScroll]
        for web in [visual, page] {
            let image = try await web.takeSnapshot(configuration: nil)
            let overlay = NSImageView(frame: web.convert(web.bounds, to: surface))
            overlay.image = image
            overlay.imageScaling = .scaleAxesIndependently
            overlays.append(overlay)
        }
        let png = try surface.renderer.snapshot(surface.scene, time: surface.time, overlays: overlays)
        try png.write(to: url)
    }
}
