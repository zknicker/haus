import AppKit

// AppKit tracks drags and release. The shared action bar paints the highlight.
@MainActor private final class MessageActionCell: NSButtonCell {
    override var isHighlighted: Bool {
        didSet { controlView?.superview?.needsDisplay = true }
    }

    override func highlight(_ flag: Bool, withFrame frame: NSRect, in view: NSView) {
        super.highlight(flag, withFrame: frame, in: view)
        view.superview?.needsDisplay = true
    }
}

public final class MessageActionButton: NSButton {
    public override class var cellClass: AnyClass? {
        get { MessageActionCell.self }
        set {}
    }

    var keyboard = false
    private var actions: MessageActions? { superview as? MessageActions }
    public var showsRing: Bool { keyboard && window?.firstResponder === self }

    public override var acceptsFirstResponder: Bool { true }

    public override func updateTrackingAreas() {
        super.updateTrackingAreas()
        for area in trackingAreas where area.owner === self { removeTrackingArea(area) }
        addTrackingArea(NSTrackingArea(rect: .zero, options: [.inVisibleRect, .mouseEnteredAndExited, .activeInKeyWindow], owner: self))
    }

    public override func mouseEntered(with event: NSEvent) {
        actions?.hover = identifier?.rawValue
        actions?.needsDisplay = true
    }

    public override func mouseExited(with event: NSEvent) {
        guard let actions else { return }
        if actions.hover == identifier?.rawValue { actions.hover = nil }
        actions.needsDisplay = true
        actions.pointerLeft(at: event.locationInWindow)
    }

    public override func mouseDown(with event: NSEvent) {
        keyboard = false
        super.mouseDown(with: event)
    }

    public override func rightMouseDown(with event: NSEvent) { actions?.rightMouseDown(with: event) }

    public override func becomeFirstResponder() -> Bool {
        guard super.becomeFirstResponder() else { return false }
        if NSApp.currentEvent?.type == .keyDown { keyboard = true }
        actions?.needsDisplay = true
        return true
    }

    public override func resignFirstResponder() -> Bool {
        guard super.resignFirstResponder() else { return false }
        actions?.needsDisplay = true
        return true
    }

    public override func keyDown(with event: NSEvent) {
        if actions?.key(event, from: self) != true { super.keyDown(with: event) }
    }
}

extension MessageActions {
    func key(_ event: NSEvent, from button: MessageActionButton) -> Bool {
        let index = button.tag
        guard controls.indices.contains(index), !event.modifierFlags.contains(.command) else { return false }
        let count = controls.count
        let next: Int
        switch event.keyCode {
        case 53: back(keyboard: true); return true
        case 36, 49, 76: button.performClick(nil); return true
        case 48:
            guard modal else { return false }
            next = (index + (event.modifierFlags.contains(.shift) ? -1 : 1) + count) % count
        case 115: next = 0
        case 119: next = count - 1
        case 123, 124, 125, 126: next = direction(event.keyCode, from: index)
        default: return false
        }
        focusButton(next, keyboard: true)
        return true
    }

    private func direction(_ key: UInt16, from index: Int) -> Int {
        let last = controls.count - 1
        if mode == .picker {
            let columns = 6
            switch key {
            case 123: return max(index - 1, index / columns * columns)
            case 124: return min(index + 1, min(last, (index / columns + 1) * columns - 1))
            case 125: return index + columns <= last ? index + columns : index
            default: return index >= columns ? index - columns : index
            }
        }
        let rowStart = controls.firstIndex { $0.semanticRole == .row } ?? controls.count
        if index < rowStart {
            switch key {
            case 123: return (index + rowStart - 1) % rowStart
            case 124: return (index + 1) % rowStart
            case 125 where rowStart <= last: return rowStart
            case 126 where rowStart <= last: return last
            default: return index
            }
        }
        switch key {
        case 125: return index == last ? rowStart : index + 1
        case 126 where index > rowStart: return index - 1
        case 126: return rowStart > 0 ? rowStart - 1 : last
        default: return index
        }
    }
}

extension NSTextView {
    public func messageLink(at point: CGPoint, in range: NSRange) -> URL? {
        guard let layout = layoutManager, let container = textContainer else { return nil }
        let origin = textContainerOrigin
        let local = CGPoint(x: point.x - origin.x, y: point.y - origin.y)
        let glyph = layout.glyphIndex(for: local, in: container)
        guard glyph < layout.numberOfGlyphs,
            layout.boundingRect(forGlyphRange: .init(location: glyph, length: 1), in: container).contains(local)
        else { return nil }
        let index = layout.characterIndexForGlyph(at: glyph)
        return messageLink(at: index, in: range)
    }

    public func messageLink(at index: Int, in range: NSRange) -> URL? {
        guard let textStorage, index < textStorage.length, NSLocationInRange(index, range) else { return nil }
        return textStorage.attribute(.link, at: index, effectiveRange: nil) as? URL
    }
}
