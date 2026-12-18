import AppKit

/// Selectable transcript text. AppKit owns text dragging, link tracking and the selection menu.
open class KitMessageText: NSTextView {
    public weak var messageHost: (any KitMessageHost)?
    public var clipboard = { NSPasteboard.general }
    open var keyboardMessage: (id: String, range: NSRange)? { nil }
    private var area: NSTrackingArea?

    open override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let area { removeTrackingArea(area) }
        let next = NSTrackingArea(rect: .zero, options: [.inVisibleRect, .mouseMoved, .mouseEnteredAndExited, .activeInKeyWindow], owner: self)
        addTrackingArea(next)
        area = next
    }

    open override func mouseMoved(with event: NSEvent) {
        super.mouseMoved(with: event)
        guard let surface = messageHost, !surface.actions.modal, !surface.actions.ownsFocus else { return }
        guard let document = surface.messageScroll.documentView else { return }
        let point = document.convert(event.locationInWindow, from: nil)
        guard !surface.actions.isOverToolbar(event.locationInWindow) else { return }
        guard selectedRange().length == 0 else {
            surface.actions.close()
            return
        }
        if let row = surface.messageID(at: point) {
            surface.actions.show(row, in: surface, at: nil)
        } else {
            surface.actions.close()
        }
    }

    open override func mouseExited(with event: NSEvent) {
        super.mouseExited(with: event)
        messageHost?.actions.pointerLeft(at: event.locationInWindow)
    }

    open override func mouseDown(with event: NSEvent) {
        messageHost?.messageScroll.cancelFollow()
        if event.modifierFlags.contains(.control), openMenu(event) { return }
        messageHost?.actions.close()
        super.mouseDown(with: event)
    }

    open override func rightMouseDown(with event: NSEvent) {
        messageHost?.messageScroll.cancelFollow()
        if !openMenu(event) { super.rightMouseDown(with: event) }
    }

    open override func copy(_ sender: Any?) {
        let range = selectedRange()
        let contents = string as NSString
        guard range.length > 0, NSMaxRange(range) <= contents.length else { return }
        let board = clipboard()
        if writeSelection(to: board, types: writablePasteboardTypes) { return }
        // AppKit can decline to export an inactive window's selection.
        board.clearContents()
        board.setString(contents.substring(with: range), forType: .string)
    }

    private func openMenu(_ event: NSEvent) -> Bool {
        let point = convert(event.locationInWindow, from: nil)
        guard !selectionContains(point),
            let surface = messageHost,
            let document = surface.messageScroll.documentView else { return false }
        let location = document.convert(point, from: self)
        guard let id = surface.messageID(at: location) else { return false }
        return surface.actions.show(id, in: surface, at: location,
            link: messageLink(at: point, in: NSRange(location: 0, length: textStorage?.length ?? 0)))
    }

    private func selectionContains(_ point: CGPoint) -> Bool {
        let selection = selectedRange()
        guard selection.length > 0, let layoutManager, let textContainer else { return false }
        let origin = textContainerOrigin
        let local = CGPoint(x: point.x - origin.x, y: point.y - origin.y)
        let index = layoutManager.characterIndex(
            for: local, in: textContainer, fractionOfDistanceBetweenInsertionPoints: nil)
        guard NSLocationInRange(index, selection) else { return false }
        let glyph = layoutManager.glyphRange(forCharacterRange: NSRange(location: index, length: 1),
                                             actualCharacterRange: nil)
        return layoutManager.boundingRect(forGlyphRange: glyph, in: textContainer).contains(local)
    }

    public override func accessibilityPerformShowMenu() -> Bool {
        guard let host = messageHost, let message = keyboardMessage,
            let row = host.messageTarget(message.id) else { return false }
        let link = messageLink(at: selectedRange().location, in: message.range)
        return host.actions.show(message.id, in: host, at: .init(x: row.box.midX, y: row.box.midY), link: link, keyboard: true)
    }

    open override func keyDown(with event: NSEvent) {
        if (event.keyCode == 36 && event.modifierFlags.contains(.control))
            || (event.keyCode == 109 && event.modifierFlags.contains(.shift)),
            accessibilityPerformShowMenu() { return }
        let caret = selectedRange()
        if (event.keyCode == 36 || event.keyCode == 76),
            event.modifierFlags.intersection([.command, .control, .option, .shift]).isEmpty,
            caret.length == 0, let textStorage, caret.location < textStorage.length,
            let url = textStorage.attribute(.link, at: caret.location, effectiveRange: nil) as? URL,
            ["chat", "agent", "https", "http"].contains(url.scheme ?? "") {
            clicked(onLink: url, at: caret.location)
            return
        }
        messageHost?.messageScroll.cancelFollow()
        super.keyDown(with: event)
    }
}
