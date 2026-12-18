import AppKit
import HausKit

private final class MessageHighlight: NSView {
    private let path: NSBezierPath
    private let tint: NSColor

    init(_ row: MessageRow, tint: NSColor) {
        self.path = row.bubble
        self.tint = tint
        super.init(frame: row.box)
        path.transform(using: .init(translationByX: -row.box.minX, byY: -row.box.minY))
    }

    required init?(coder: NSCoder) { nil }
    override var isFlipped: Bool { true }
    override func hitTest(_ point: NSPoint) -> NSView? { nil }

    override func draw(_ dirtyRect: NSRect) {
        tint.setFill()
        path.fill()
    }
}

final class MessageText: NSTextView {
    weak var transcript: Transcript?
    var clipboard = { NSPasteboard.general }
    private var area: NSTrackingArea?
    weak var highlight: NSView?

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let area { removeTrackingArea(area) }
        let next = NSTrackingArea(rect: .zero, options: [.inVisibleRect, .mouseMoved, .mouseEnteredAndExited, .activeInKeyWindow], owner: self)
        addTrackingArea(next)
        area = next
    }

    override func draw(_ dirtyRect: NSRect) {
        if let transcript, let surface = transcript.surface {
            let colors = Palette(surface.scene)
            for row in transcript.rows where dirtyRect.intersects(row.box) && row.body {
                let path = row.bubble
                colors[row.mine ? .accent : row.end ? .peer_bubble : .agent_bubble].setFill()
                path.fill()
                if let reply = transcript.focusedReply, reply == row.message.id {
                    colors[.accent].setStroke()
                    path.lineWidth = 2
                    path.stroke()
                }
                for code in row.code where dirtyRect.intersects(code.box) {
                    code.draw(colors)
                }
            }
        }
        super.draw(dirtyRect)
    }

    func flash(_ row: MessageRow) {
        guard let transcript, let surface = transcript.surface else { return }
        let tint = Palette(surface.scene)[.accent].withAlphaComponent(0.24)
        let mark = MessageHighlight(row, tint: tint)
        mark.wantsLayer = true
        mark.setAccessibilityElement(false)
        addSubview(mark)
        highlight?.removeFromSuperview()
        highlight = mark
        NSAnimationContext.runAnimationGroup { animation in
            animation.duration = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion ? 0 : 0.9
            mark.animator().alphaValue = 0
        } completionHandler: {
            Task { @MainActor in mark.removeFromSuperview() }
        }
    }

    override func mouseMoved(with event: NSEvent) {
        super.mouseMoved(with: event)
        guard let surface = transcript?.surface, !surface.actions.modal else { return }
        let point = convert(event.locationInWindow, from: nil)
        guard surface.commands.isHidden, !surface.actions.isOverToolbar(event.locationInWindow) else { return }
        guard selectedRange().length == 0 else {
            surface.actions.close()
            return
        }
        if let row = transcript?.row(at: point), surface.client.selected?.isReadOnly != true {
            surface.actions.show(row, in: surface, at: nil)
        } else {
            surface.actions.close()
        }
    }

    override func mouseExited(with event: NSEvent) {
        super.mouseExited(with: event)
        if let actions = transcript?.surface?.actions, !actions.modal, !actions.isOverToolbar(event.locationInWindow) {
            actions.close()
        }
    }

    override func mouseDown(with event: NSEvent) {
        transcript?.motion.cancel()
        if event.modifierFlags.contains(.control), openMenu(event) { return }
        transcript?.surface?.actions.close()
        super.mouseDown(with: event)
    }

    override func rightMouseDown(with event: NSEvent) {
        transcript?.motion.cancel()
        if !openMenu(event) { super.rightMouseDown(with: event) }
    }

    override func copy(_ sender: Any?) {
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
            let surface = transcript?.surface,
            let row = transcript?.row(at: point) else { return false }
        return surface.actions.show(row, in: surface, at: point)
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

    override func accessibilityPerformShowMenu() -> Bool {
        guard let surface = transcript?.surface, let row = transcript?.rows.first(where: {
            $0.message.posted != nil && NSLocationInRange(selectedRange().location, $0.range) && visibleRect.intersects($0.box)
        }) ?? transcript?.rows.last(where: { $0.message.posted != nil && visibleRect.intersects($0.box) }) else { return false }
        return surface.actions.show(row, in: surface, at: .init(x: row.box.midX, y: row.box.midY), keyboard: true)
    }

    override func keyDown(with event: NSEvent) {
        if (event.keyCode == 36 && event.modifierFlags.contains(.control))
            || (event.keyCode == 109 && event.modifierFlags.contains(.shift)),
            accessibilityPerformShowMenu() { return }
        let caret = selectedRange()
        if (event.keyCode == 36 || event.keyCode == 76),
            event.modifierFlags.intersection([.command, .control, .option, .shift]).isEmpty,
            caret.length == 0, let textStorage, caret.location < textStorage.length,
            let url = textStorage.attribute(.link, at: caret.location, effectiveRange: nil) as? URL,
            url.scheme == "chat" || url.scheme == "agent" {
            clicked(onLink: url, at: caret.location)
            return
        }
        transcript?.motion.cancel()
        super.keyDown(with: event)
    }
}

private extension MessageRow {
    var bubble: NSBezierPath {
        let r = min(KitMetrics.bubbleRadius, box.width/2, box.height/2)
        let tl = !end && follows ? r/3 : r
        let tr = end && follows ? r/3 : r
        let br = end && continues ? r/3 : r
        let bl = !end && continues ? r/3 : r
        let a = CGPoint(x: box.minX, y: box.minY)
        let b = CGPoint(x: box.maxX, y: box.minY)
        let c = CGPoint(x: box.maxX, y: box.maxY)
        let d = CGPoint(x: box.minX, y: box.maxY)
        let path = NSBezierPath()
        path.move(to: .init(x: box.midX, y: box.minY))
        for (from, to, radius) in [(b,c,tr),(c,d,br),(d,a,bl),(a,b,tl)] {
            path.appendArc(from: from, to: to, radius: radius)
        }
        path.close()
        return path
    }
}
