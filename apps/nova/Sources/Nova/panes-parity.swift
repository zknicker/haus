import AppKit
import HausKit
import WebKit

extension Parity {
    private struct PaneReport: Encodable {
        let chatId, messageId, draft, url, title: String
        let left: [String]
    }

    static func panes(_ surface: Surface, draft: String, marker: String, output: URL) async throws {
        guard let port = UInt16(ProcessInfo.processInfo.environment["NOVA_PAGE_PORT"] ?? ""),
            let window = surface.window, let chat = surface.client.selected
        else {
            throw Failure(reason: "Missing local page fixture")
        }
        let address = "http://127.0.0.1:\(port)/\(marker)"
        let source = "`\(address)` [\(address)](mailto:test@example.com) [open](\(address))"
        let sample = inlineMarkdown(source, palette: Palette(surface.scene))
        var links: [NSRange] = []
        sample.enumerateAttribute(.link, in: NSRange(location: 0, length: sample.length)) { value, range, _ in
            if value != nil { links.append(range) }
        }
        guard links == [(sample.string as NSString).range(of: "open")] else {
            throw Failure(reason: "Code and non-web Markdown link labels must stay inert")
        }
        let view = surface.transcript.view
        guard let (range, message) = surface.transcript.ranges.first(where: { $0.1.content == address }),
            visible(in: surface, matching: [address]).map(\.id) == [message.id],
            let url = view.textStorage?.attribute(.link, at: range.location, effectiveRange: nil) as? URL,
            url.absoluteString == address
        else { throw Failure(reason: "Missing visible web link") }
        try type(draft, in: surface)
        let rect = window.convertFromScreen(view.firstRect(forCharacterRange: range, actualRange: nil))
        let point = CGPoint(x: rect.midX, y: rect.midY)
        let index = view.characterIndexForInsertion(at: view.convert(point, from: nil))
        guard surface.hitTest(surface.superview?.convert(point, from: nil) ?? point) === view,
            NSLocationInRange(index, range),
            view.textStorage?.attribute(.link, at: index, effectiveRange: nil) as? URL == url
        else { throw Failure(reason: "Link is obscured or outside the message") }
        view.clicked(onLink: url, at: index)
        let browser = surface.scene.browser
        try await wait("Show the loaded page and its title beside the chat") {
            browser.current?.url == url && browser.current?.title == "Haus field notes"
                && browser.current?.isLoading == false
                && surface.buttons.contains { $0.title == "Tab Haus field notes" }
        }
        guard let page = browser.current else { throw Failure(reason: "No live web view") }
        var left: [String] = []
        func observe(_ name: String) async throws {
            try await wait("Load #\(name)") {
                surface.client.selected?.name == name && !surface.client.isReading
            }
            guard browser.current === page, page.window === window, !page.isHiddenOrHasHiddenAncestor,
                page.url == url, !page.isLoading, surface.bounds.contains(page.frame),
                page.frame.width >= 420, page.frame.height > 0,
                surface.editorScroll.frame.maxX < page.frame.minX,
                surface.transcript.scroll.frame.maxX < page.frame.minX,
                !surface.editorScroll.isHidden, !surface.transcript.scroll.isHidden,
                surface.buttons.contains(where: { $0.title == "Tab #\(name)" }),
                surface.buttons.contains(where: { $0.title == "Tab Haus field notes" }),
                surface.editor.accessibilityLabel() == "Message #\(name)",
                surface.editor.string == (name == "all" ? draft : "")
            else {
                throw Failure(reason: "Expected live, nonoverlapping panes showing #\(name) and field notes")
            }
            left.append(name)
        }
        try await observe("all")
        try resize(surface, page: page, window: window)
        try press("#product", in: surface)
        try await observe("product")
        try await snapshot(page, surface: surface, output: output, file: "nova-product.png")
        try press("Back", in: surface)
        try await observe("all")
        try await snapshot(page, surface: surface, output: output, file: "nova.png")
        try swap(surface, page: page, window: window, draft: draft)
        surface.swapPanes()
        try await snapshot(page, surface: surface, output: output, file: "nova-swapped.png")
        try lifetime.saveWorkspace()
        let report = PaneReport(
            chatId: chat.id, messageId: message.id, draft: surface.editor.string,
            url: page.url?.absoluteString ?? "", title: page.title ?? "", left: left)
        try press("Close Haus field notes", in: surface)
        guard browser.current == nil, page.superview == nil, surface.editorScroll.frame.maxX > page.frame.minX,
            surface.divider.isHidden, !surface.divider.isAccessibilityElement(),
            surface.editor.string == draft
        else { throw Failure(reason: "Closing did not restore the draft and width") }
        try duplicateTab(surface, window: window, output: output)
        try JSONEncoder().encode(report).write(to: output.appendingPathComponent("nova.json"))
    }

    private static func snapshot(_ page: WKWebView, surface: Surface, output: URL, file: String) async throws {
        let image = try await page.takeSnapshot(configuration: nil)
        let overlay = NSImageView(frame: page.frame)
        overlay.image = image
        overlay.imageScaling = .scaleAxesIndependently
        let png = try surface.renderer.snapshot(
            surface.scene, time: surface.time,
            overlays: [surface.transcript.scroll, surface.editorScroll, overlay])
        try png.write(to: output.appendingPathComponent(file))
    }

    static func restorePanes(_ surface: Surface, draft: String, marker: String, output: URL) async throws {
        let scene = surface.scene
        try await wait("Reload the saved page and editor") {
            scene.browser.current?.title == "Haus field notes" && scene.browser.current?.isLoading == false
                && surface.client.selected?.isAll == true && surface.editor.string == draft
        }
        let saved = try JSONDecoder().decode([WorkspaceState].self,
            from: Data(contentsOf: output.appending(path: "workspace.json")))
        guard let page = scene.browser.current, scene.browser.pages.count == 1,
            scene.panesSwapped, page.frame.maxX < surface.editorScroll.frame.minX,
            scene.divider == saved.first?.divider, scene.divider > 0, page.url?.lastPathComponent == marker,
            scene.webFocused, (surface.window?.firstResponder as? NSView)?.isDescendant(of: page) == true
        else { throw Failure(reason: "Restored browser lost orientation, width, focus or page identity") }
        try await snapshot(page, surface: surface, output: output, file: "nova-restored.png")
    }

    private static func duplicateTab(_ surface: Surface, window: NSWindow, output: URL) throws {
        let row = try target("#all", in: surface)
        let point = surface.convert(CGPoint(x: row.frame.midX, y: row.frame.midY), to: nil)
        // NSEvent.mouseEvent assigns button zero even for .otherMouseDown.
        guard
            let event = CGEvent(
                mouseEventSource: nil, mouseType: .otherMouseDown, mouseCursorPosition: point, mouseButton: .center),
            let click = NSEvent(cgEvent: event), click.buttonNumber == 2
        else { throw Failure(reason: "Missing middle click") }
        row.otherMouseDown(with: click)
        let duplicates = surface.buttons.filter { $0.title == "Tab #all" }
        guard duplicates.count == 2 else {
            throw Failure(reason: "Expected two #all tabs, got \(duplicates.count)")
        }
        guard window.makeFirstResponder(duplicates[1]),
            let focus = surface.scene.focus,
            surface.scene.controls.filter({ surface.scene.identifier($0) == focus }).count == 1,
            duplicates[1].identifier?.rawValue == focus
        else { throw Failure(reason: "Two tabs with the same title shared focus") }
        try capture(surface, to: output.appendingPathComponent("nova-duplicate.png"))
    }

    /// Swaps both ways from each focused side, then walks keyboard focus across the divider.
    private static func swap(_ surface: Surface, page: WKWebView, window: NSWindow, draft: String) throws {
        let chat = surface.editorScroll
        func inPage() -> Bool { (window.firstResponder as? NSView)?.isDescendant(of: page) == true }
        func check(swapped: Bool, _ reason: String) throws {
            let (lead, trail) = swapped ? (page.frame, chat.frame) : (chat.frame, page.frame)
            guard surface.scene.panesSwapped == swapped, !page.isHiddenOrHasHiddenAncestor,
                lead.maxX <= surface.divider.frame.minX + 6, trail.minX >= surface.divider.frame.maxX - 6,
                surface.transcript.scroll.frame.maxX <= (swapped ? surface.bounds.maxX : page.frame.minX),
                surface.transcript.scroll.frame.minX >= (swapped ? page.frame.maxX : 0),
                page.frame.width >= 420, chat.frame.width > 0, surface.editor.string == draft,
                surface.hitTest(surface.convert(CGPoint(x: surface.divider.frame.midX, y: surface.divider.frame.midY),
                    to: surface.superview)) === surface.divider
            else { throw Failure(reason: "\(reason): \(page.frame) vs \(chat.frame), divider \(surface.divider.frame)") }
        }
        for focusWeb in [true, false] {
            if focusWeb { surface.focusPage() } else { surface.focusComposer() }
            surface.trackPaneFocus()
            let width = page.frame.width, editorWidth = chat.frame.width
            surface.swapPanes()
            try check(swapped: true, "Swapped panes must put the live page left of the chat")
            guard abs(page.frame.width - width) < 2, abs(chat.frame.width - editorWidth) < 2,
                inPage() == focusWeb, (window.firstResponder === surface.editor) != focusWeb,
                surface.scene.webFocused == focusWeb
            else { throw Failure(reason: "Swapping must keep the page's width and the focused side") }
            let edge = page.frame.maxX
            surface.divider.setAccessibilityValue(surface.divider.frame.midX + (focusWeb ? 12 : -12))
            guard focusWeb ? page.frame.maxX > edge : page.frame.maxX < edge else { throw Failure(reason: "Swapped divider must resize the page") }
            surface.swapPanes()
            try check(swapped: false, "Swapping back must restore the chat on the left")
            guard inPage() == focusWeb else { throw Failure(reason: "Swapping back lost the focused side") }
        }
        surface.swapPanes()
        surface.focusPane(trailing: false)
        guard inPage(), surface.scene.webFocused else { throw Failure(reason: "Left pane focus must reach the swapped page") }
        surface.focusPane(trailing: true)
        guard window.firstResponder === surface.editor else { throw Failure(reason: "Right pane focus must reach the swapped chat") }
        guard window.makeFirstResponder(surface.divider) else { throw Failure(reason: "Divider refused focus") }
        try chatKey(surface.divider, 48)
        guard window.firstResponder === surface.editor else { throw Failure(reason: "Tab must enter the trailing chat") }
        _ = window.makeFirstResponder(surface.divider)
        try chatKey(surface.divider, 48, flags: .shift)
        guard inPage() else { throw Failure(reason: "Shift-Tab must enter the leading page") }
        surface.swapPanes()
        surface.focusPane(trailing: true)
        guard inPage(), !surface.scene.panesSwapped else { throw Failure(reason: "Swapping back must restore pane focus order") }
    }

    private static func resize(_ surface: Surface, page: WKWebView, window: NSWindow) throws {
        let divider = surface.divider
        let before = page.frame
        let point = CGPoint(x: divider.frame.midX, y: divider.frame.midY)
        let id = divider.identifier
        let children = surface.accessibilityChildren() ?? []
        guard children.compactMap({ $0 as? NSView }).filter({ $0.accessibilityRole() == .splitter && $0 !== surface.sidebarDivider }) == [divider],
            divider.isAccessibilityEnabled(), divider.accessibilityRole() == .splitter,
            let minimum = divider.accessibilityMinValue() as? NSNumber,
            let maximum = divider.accessibilityMaxValue() as? NSNumber, maximum.doubleValue > minimum.doubleValue,
            surface.hitTest(surface.convert(point, to: surface.superview)) === divider
        else { throw Failure(reason: "Expected one enabled, bounded pane splitter at the visible divider") }
        for type in [NSEvent.EventType.leftMouseDown, .leftMouseDragged, .leftMouseUp] {
            let x = type == .leftMouseDown ? point.x : point.x + 24
            guard let event = NSEvent.mouseEvent(
                with: type, location: surface.convert(CGPoint(x: x, y: point.y), to: nil),
                modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
                windowNumber: window.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: 1)
            else { throw Failure(reason: "Missing divider mouse event") }
            switch type {
            case .leftMouseDown: divider.mouseDown(with: event)
            case .leftMouseDragged: divider.mouseDragged(with: event)
            default: divider.mouseUp(with: event)
            }
        }
        let draggedEdge = page.frame.minX
        guard draggedEdge > before.minX, page.frame.width >= 420, window.firstResponder === divider,
            surface.scene.focusRing == nil,
            let key = NSEvent.keyEvent(
                with: .keyDown, location: .zero, modifierFlags: [], timestamp: 0,
                windowNumber: window.windowNumber, context: nil, characters: "\u{F702}",
                charactersIgnoringModifiers: "\u{F702}", isARepeat: false, keyCode: 123)
        else {
            throw Failure(reason: "Dragging must move the live page without a keyboard focus ring")
        }
        divider.keyDown(with: key)
        guard page.frame.minX < draggedEdge, divider.identifier == id, window.firstResponder === divider,
            surface.scene.focusRing == id?.rawValue
        else {
            throw Failure(reason: "Keyboard resizing must show the ring without moving focus")
        }
        let afterKeyboard = page.frame
        divider.setAccessibilityValue(maximum.doubleValue + 40)
        guard divider.accessibilityValue() as? NSNumber == maximum, page.frame.width >= 420,
            page.frame.minX > afterKeyboard.minX, !divider.accessibilityPerformIncrement()
        else { throw Failure(reason: "Accessibility resize must clamp to the trailing pane minimum") }
        divider.setAccessibilityValue(minimum.doubleValue - 40)
        guard divider.accessibilityValue() as? NSNumber == minimum, !divider.accessibilityPerformDecrement() else {
            throw Failure(reason: "Accessibility resize must clamp to the leading pane minimum")
        }
        divider.setAccessibilityValue(afterKeyboard.minX - 1)
        try chatKey(divider, 48)
        guard let web = window.firstResponder as? NSView, web.isDescendant(of: page),
            window.makeFirstResponder(divider)
        else { throw Failure(reason: "Tab from the divider did not enter the web page") }
        try chatKey(divider, 48, flags: .shift)
        guard window.firstResponder === surface.editor else {
            throw Failure(reason: "Shift-Tab from the divider did not return to chat")
        }
    }
}
