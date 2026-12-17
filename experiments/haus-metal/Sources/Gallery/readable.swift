import AppKit

/// An unbordered text view lets the system own selection, lookup, and native copying.
@MainActor final class Readable: NSTextView {
    weak var host: GalleryView?
    var item: Command?

    override func mouseDown(with event: NSEvent) {
        if event.modifierFlags.contains(.control), presentMenu(event) { return }
        host?.scene.keyboardNavigation = false
        host?.refreshFocus()
        super.mouseDown(with: event)
    }

    private func presentMenu(_ event: NSEvent) -> Bool {
        guard selectedRange().length == 0, let host, let item else { return false }
        return host.openContext(item, at: host.convert(event.locationInWindow, from: nil))
    }

    override func rightMouseDown(with event: NSEvent) {
        if !presentMenu(event) { super.rightMouseDown(with: event) }
    }

    override func accessibilityPerformShowMenu() -> Bool {
        if let item, let host, host.openContext(item) { return true }
        return super.accessibilityPerformShowMenu()
    }

    override func menu(for event: NSEvent) -> NSMenu? {
        let system = super.menu(for: event)
        guard let item, let extra = host?.contextMenu(for: item) else { return system }
        if selectedRange().length > 0, let system {
            system.addItem(.separator())
            for choice in extra.items { system.addItem(choice.copy() as! NSMenuItem) }
            return system
        }
        return extra
    }

    override func keyDown(with event: NSEvent) {
        if event.keyCode == 48 || event.keyCode == 53 || event.keyCode == 109
            || (event.keyCode == 36 && event.modifierFlags.contains(.control))
        {
            host?.keyDown(with: event)
        } else {
            super.keyDown(with: event)
        }
    }

    override func becomeFirstResponder() -> Bool {
        guard super.becomeFirstResponder() else { return false }
        host?.scene.focus = item?.id
        host?.refreshFocus()
        return true
    }
}

extension GalleryView {
    func alignReadable(_ palette: Palette) -> Int32 {
        var receiptHeight: Int32 = 0
        let current = scene.controls.filter { $0.semanticRole == .message }
        for (id, scroll) in readable where !current.contains(where: { $0.id == id }) {
            scroll.removeFromSuperview()
            readable[id] = nil
        }
        for item in current {
            let scroll = readable[item.id] ?? NSScrollView()
            if scroll.documentView == nil {
                let text = Readable(frame: item.bounds)
                text.host = self
                text.isEditable = false
                text.isSelectable = true
                text.focusRingType = .none
                text.drawsBackground = false
                text.isVerticallyResizable = true
                text.autoresizingMask = [.width]
                text.textContainer?.widthTracksTextView = true
                text.textContainer?.lineFragmentPadding = 0
                scroll.drawsBackground = false
                scroll.scrollerStyle = .overlay
                scroll.documentView = text
                addSubview(scroll)
                readable[item.id] = scroll
            }
            scroll.frame = item.bounds
            let text = scroll.documentView as! Readable
            text.item = item
            text.minSize = scroll.bounds.size
            text.setFrameSize(scroll.bounds.size)
            if item.copyContent == .markdown {
                let rich = inlineMarkdown(item.title, palette: palette)
                if !text.attributedString().isEqual(to: rich) { text.textStorage?.setAttributedString(rich) }
            } else {
                let value = scene.readableText(item)
                if text.string != value { text.string = value }
                text.font = palette.fonts[item.copyContent == .snippet ? 6 : 0]
                text.textColor = palette.colors[Int(item.ink)]
            }
            let bubble = scene.controlFrame(item).type == .controlFrame
            if let font = text.font {
                let line = ceil(font.ascender - font.descender + font.leading)
                text.textContainerInset.height = bubble ? max(0, (21 - line) / 2) : 0
            }
            text.setAccessibilityLabel(item.copyContent == .snippet ? "Code" : "Message")
            text.sizeToFit()
            if item.copyContent == .sent || item.copyContent == .history, let layout = text.layoutManager,
                let container = text.textContainer
            {
                layout.ensureLayout(for: container)
                let height = ceil(layout.usedRect(for: container).height)
                if !scene.modal { receiptHeight = Int32(height) }
                scroll.hasVerticalScroller = height > item.bounds.height
            }
        }
        return receiptHeight
    }
}
