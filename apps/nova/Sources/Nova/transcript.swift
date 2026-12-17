import AppKit
import HausKit
import HausModels

@MainActor final class Transcript: NSObject, NSTextViewDelegate {
    var openLink: (URL) -> Void = { _ in }
    let scroll = NSScrollView()
    let view = MessageText(frame: .zero)
    weak var surface: Surface?
    private var displayed: [TranscriptEntry] = []
    private var viewer: String?
    private var chatID: String?
    private var serverID: String?
    private var light: Int32?
    private var width: CGFloat = 0
    private(set) var rows: [MessageRow] = []
    var ranges: [(NSRange, ChatMessage)] {
        rows.compactMap { row in row.message.posted.map { (row.range, $0) } }
    }
    var focusedReply: String?
    let media = TranscriptMedia()
    var decorations: [NSView] = []
    var updating = false

    override init() {
        super.init()
        view.transcript = self
        view.delegate = self
        scroll.drawsBackground = false
        scroll.borderType = .noBorder
        scroll.hasVerticalScroller = true
        scroll.scrollerStyle = .overlay
        scroll.autohidesScrollers = true
        view.isEditable = false
        view.isSelectable = true
        view.focusRingType = .none
        view.linkTextAttributes = [.cursor: NSCursor.pointingHand]
        view.drawsBackground = false
        view.isVerticallyResizable = true
        view.autoresizingMask = [.width]
        view.textContainerInset = CGSize(width: 8, height: 18)
        view.textContainer?.lineFragmentPadding = 0
        view.textContainer?.widthTracksTextView = true
        view.setAccessibilityLabel("Messages")
        scroll.documentView = view
    }

    func textView(_ textView: NSTextView, clickedOnLink link: Any, at charIndex: Int) -> Bool {
        if let url = link as? URL, url.isWebLink { openLink(url) }
        return true
    }

    func visibleSequence(in id: String) -> Int {
        guard !view.isHiddenOrHasHiddenAncestor else { return 0 }
        return rows.last {
            $0.message.posted?.chatID == id && view.visibleRect.intersects($0.fullBounds)
        }?.message.posted?.sequence ?? 0
    }

    func show(in surface: Surface, frame: CGRect?) {
        self.surface = surface
        let client = surface.client
        let switched = chatID != client.chatID || serverID != client.server?.id || viewer != client.viewerID
        if switched {
            chatID = client.chatID
            serverID = client.server?.id
        }
        let canonical = client.messages ?? []
        let pending = switched ? [] : displayed.filter { $0.posted == nil }
        let (outgoing, submitted) = reconcile(pending, with: canonical, in: client)
        let messages = frame == nil ? [] : canonical.map(TranscriptEntry.init) + outgoing
        let follow = switched || submitted || view.visibleRect.maxY >= view.bounds.maxY - view.textContainerInset.height
        updating = true
        defer { updating = false }
        scroll.isHidden = frame == nil
        if let frame { scroll.frame = frame }
        let size = scroll.contentSize
        let rebuild = switched || displayed != messages || light != surface.scene.light || width != size.width
        if rebuild {
            let focused = view.window?.firstResponder as? NSButton
            let key = !switched && focused?.isDescendant(of: view) == true ? focused?.identifier : nil
            let reaction = (focused?.superview as? ReactionPile)?.messageID
            let saved = view.selectedRange()
            let selected = rows.first(where: { NSLocationInRange(saved.location, $0.range) })
            let first = rows.first { view.visibleRect.intersects($0.fullBounds) }
            let offset = (first?.box.minY ?? 0) - view.visibleRect.minY
            displayed = messages
            viewer = client.viewerID
            light = surface.scene.light
            width = size.width
            if switched {
                surface.actions.close()
                media.reset()
            }
            view.minSize = size
            view.setFrameSize(size)
            let style = MessageBody(palette: Palette(surface.scene), width: width - 16, viewer: viewer)
            let (text, next) = style.layout(messages)
            view.textStorage?.setAttributedString(text)
            rows = next
            view.sizeToFit()
            layoutRows()
            decorate(in: surface, switched: switched)
            if let key {
                if let button = control(key) {
                    view.window?.makeFirstResponder(button)
                } else if let reaction, let previous = focused as? ReactionButton {
                    let pile = decorations.compactMap { $0 as? ReactionPile }.first { $0.messageID == reaction }
                    let peer = pile?.stickers.first { $0.emoji == previous.emoji }
                    let sibling: NSView? = peer ?? pile?.stickers.first
                    view.window?.makeFirstResponder(sibling ?? view)
                }
            }
            if !switched, let selected, let current = rows.first(where: { $0.message.sameRow(as: selected.message) }) {
                let start = current.range.location + saved.location - selected.range.location
                if start + saved.length <= text.length {
                    view.setSelectedRange(.init(location: start, length: saved.length))
                }
            }
            if !follow, let first, let anchor = rows.first(where: { $0.message.sameRow(as: first.message) }) {
                view.scroll(CGPoint(x: 0, y: max(0, anchor.box.minY - offset)))
            }
        }
        if focusedReply != client.draft.replyTarget?.id {
            focusedReply = client.draft.replyTarget?.id
            view.needsDisplay = true
        }
        if let id = client.takeMessageJump(), let row = rows.first(where: { $0.message.id == id }) {
            let y = max(0, row.box.midY - view.visibleRect.height / 2)
            view.scroll(CGPoint(x: 0, y: y))
            view.flash(row)
        } else if follow && frame != nil {
            view.scrollToEndOfDocument(nil)
        }
    }

    private func layoutRows() {
        guard let layout = view.layoutManager, let container = view.textContainer else { return }
        layout.ensureLayout(for: container)
        let origin = view.textContainerOrigin
        for i in rows.indices {
            let glyphs = layout.glyphRange(forCharacterRange: rows[i].range, actualCharacterRange: nil)
            // A multiline glyph bounding box includes the whole container. Only the used
            // line fragments define the bubble and the attachment strip's trailing edge.
            var rect = CGRect.null
            layout.enumerateLineFragments(forGlyphRange: glyphs) { _, used, _, _, _ in
                rect = rect.union(used)
            }
            guard !rect.isNull else { continue }
            rect = rect.offsetBy(dx: origin.x, dy: origin.y)
            rect = rect.insetBy(dx: -KitMetrics.bubbleX, dy: -KitMetrics.bubbleY)
            if rows[i].end { rect.size.width = view.bounds.width - origin.x - rect.minX }
            if !rows[i].body { rect.size.height = 4 }
            rows[i].box = rect
        }
        view.needsDisplay = true
    }

    func row(at point: CGPoint) -> MessageRow? {
        rows.last { $0.message.posted != nil && $0.fullBounds.insetBy(dx: -5, dy: -3).contains(point) }
    }
}

private final class MessageHighlight: NSView {
    override func hitTest(_ point: NSPoint) -> NSView? { nil }
}

final class MessageText: NSTextView {
    weak var transcript: Transcript?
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
                colors[row.mine ? .accent : row.end ? .secondary : .agent_bubble].setFill()
                path.fill()
                if let reply = transcript.focusedReply, reply == row.message.id {
                    colors[.accent].setStroke()
                    path.lineWidth = 2
                    path.stroke()
                }
            }
        }
        super.draw(dirtyRect)
    }

    func flash(_ row: MessageRow) {
        guard let transcript, let surface = transcript.surface else { return }
        let mark = MessageHighlight(frame: row.box)
        mark.wantsLayer = true
        mark.layer?.cornerRadius = KitMetrics.bubbleRadius
        mark.layer?.backgroundColor = Palette(surface.scene)[.accent].withAlphaComponent(0.24).cgColor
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
        guard surface.commands.isHidden, !surface.actions.isOverToolbar(event.locationInWindow),
            selectedRange().length == 0 else { return }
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
        if event.modifierFlags.contains(.control), openMenu(event) { return }
        transcript?.surface?.actions.close()
        super.mouseDown(with: event)
    }

    override func rightMouseDown(with event: NSEvent) {
        if !openMenu(event) { super.rightMouseDown(with: event) }
    }

    private func openMenu(_ event: NSEvent) -> Bool {
        let point = convert(event.locationInWindow, from: nil)
        guard let surface = transcript?.surface, selectedRange().length == 0,
            let row = transcript?.row(at: point) else { return false }
        surface.actions.show(row, in: surface, at: point)
        return true
    }

    override func accessibilityPerformShowMenu() -> Bool {
        guard let surface = transcript?.surface, let row = transcript?.rows.first(where: {
            $0.message.posted != nil && NSLocationInRange(selectedRange().location, $0.range) && visibleRect.intersects($0.box)
        }) ?? transcript?.rows.last(where: { $0.message.posted != nil && visibleRect.intersects($0.box) }) else { return false }
        surface.actions.show(row, in: surface, at: .init(x: row.box.midX, y: row.box.midY), keyboard: true)
        return true
    }

    override func keyDown(with event: NSEvent) {
        if (event.keyCode == 36 && event.modifierFlags.contains(.control)) || event.keyCode == 109,
            accessibilityPerformShowMenu() { return }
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
