import AppKit
import Bridge
import Display
import HausKit
import HausModels

/// The hover bar and both menu levels share the same Kit display list as Gallery.
final class MessageActions: NSView, DisplayScene {
    enum Mode: Int32 { case hover, context, picker }
    private enum Choice: Int32 { case react, copy, reply, picker }
    private weak var surface: Surface?
    private weak var previous: NSResponder?
    private var origin = CGRect.zero
    private var link: URL?
    private(set) var mode = Mode.hover
    private(set) var messageID: String?
    private(set) var items: [Command] = []
    private(set) var controls: [Command] = []
    var buttons: [NSButton] { subviews.compactMap { $0 as? NSButton } }
    var modal: Bool { !isHidden && mode != .hover }
    var size: CGSize { bounds.size }
    var light: Int32 { surface?.scene.light ?? 1 }
    var focus: String? { nil }
    var hover: String?
    var pressed: String? { nil }
    override var isFlipped: Bool { true }

    func identifier(_ item: Command) -> String { item.title }
    func text(_ item: Command) -> String { item.title }

    override init(frame: CGRect) {
        super.init(frame: frame)
        isHidden = true
    }

    required init?(coder: NSCoder) { nil }

    func show(_ row: MessageRow, in surface: Surface, at point: CGPoint?, keyboard: Bool = false) {
        guard let message = row.message.posted, surface.commands.isHidden, surface.viewer.isHidden else { return }
        if point == nil, !isHidden && (modal || messageID == row.message.id) { return }
        let view = surface.transcript.view
        self.surface = surface
        frame = surface.bounds
        messageID = row.message.id
        mode = point == nil ? .hover : .context
        link = nil
        if let point {
            previous = window?.firstResponder
            origin = CGRect(origin: convert(point, from: view), size: .zero)
            let index = view.characterIndexForInsertion(at: point)
            if NSLocationInRange(index, row.range) {
                link = view.textStorage?.attribute(.link, at: index, effectiveRange: nil) as? URL
            }
        } else {
            origin = convert(row.box, from: view)
        }
        isHidden = false
        render(message, keyboard: keyboard)
        if modal { surface.viewportChanged() }
    }

    private func render(_ message: ChatMessage, keyboard: Bool, restoring: Bool = false) {
        guard let surface else { return }
        let own = Set(message.reactions.filter { group in
            group.actors.contains { $0.kind == .human && $0.id == surface.client.viewerID }
        }.map(\.emoji))
        var selected: UInt64 = 0
        for i in 0..<64 {
            guard let glyph = nova_reaction(Int32(i)) else { break }
            if own.contains(String(cString: glyph)) { selected |= 1 << i }
        }
        let area = modal ? bounds : surface.transcript.scroll.frame
        func populate() -> Int {
            Int(nova_message_actions(mode.rawValue, MessageRect(area), MessageRect(origin), selected,
                link == nil ? 0 : 1, surface.client.selected?.isReadOnly == true ? 0 : 1, &items, Int32(items.count)))
        }
        items = Array(repeating: Command(), count: 128)
        let count = populate()
        if count > items.count {
            items = Array(repeating: Command(), count: count)
            _ = populate()
        }
        items.removeSubrange(count...)
        let start = items.lastIndex { $0.type == .modal } ?? 0
        controls = items[start...].filter { $0.type == .target }
        hover = nil
        for button in buttons { button.removeFromSuperview() }
        for (i, item) in controls.enumerated() {
            let button = MenuAction(title: item.title, target: self, action: #selector(choose))
            button.tag = i
            button.isBordered = false
            button.isTransparent = true
            button.focusRingType = .none
            button.frame = item.bounds
            button.toolTip = item.title
            button.setAccessibilityLabel(item.title)
            if item.semanticRole == .gridCell || item.option == Choice.react.rawValue {
                button.setAccessibilityRole(.checkBox)
                button.setAccessibilityValue(item.selected != 0)
            }
            addSubview(button)
        }
        setAccessibilityLabel(mode == .picker ? "Add a reaction" : "Message actions")
        if modal {
            let target = restoring ? controls.firstIndex { $0.title == "Add reaction" } : 0
            if let target { focusButton(target, keyboard: keyboard) }
        }
        needsDisplay = true
    }

    @objc private func choose(_ sender: NSButton) {
        guard let surface, sender.superview === self,
            let message = surface.client.messages?.first(where: { $0.id == messageID }) else { return close() }
        let item = controls[sender.tag]
        switch Choice(rawValue: item.option)! {
        case .picker:
            mode = .picker
            render(message, keyboard: sender.showsRing)
        case .copy:
            let text = item.value == -1 ? link?.absoluteString : message.content
            close()
            guard let text else { return }
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(text, forType: .string)
        case .reply:
            close()
            surface.client.beginReply(to: message.id)
            surface.window?.makeFirstResponder(surface.editor)
        case .react:
            close()
            if let emoji = nova_reaction(item.value) {
                surface.client.toggleReaction(messageID: message.id, emoji: String(cString: emoji))
            }
        }
    }

    func close() {
        guard !isHidden else { return }
        let returnFocus = modal
        isHidden = true
        for button in buttons { button.removeFromSuperview() }
        messageID = nil
        if returnFocus {
            window?.makeFirstResponder(previous)
            surface?.viewportChanged()
        }
        previous = nil
    }

    override func draw(_ dirtyRect: NSRect) {
        if let context = NSGraphicsContext.current?.cgContext { drawContent(in: context) }
        let colors = Palette(self)
        for button in buttons where button.showsRing || hover == button.title || button.isHighlighted {
            let r = CGFloat(controls[button.tag].radius)
            let path = NSBezierPath(roundedRect: button.frame, xRadius: r, yRadius: r)
            if button.showsRing {
                colors[.focus].setStroke()
                path.lineWidth = 2
                path.stroke()
            }
            if hover == button.title || button.isHighlighted {
                colors[.text].withAlphaComponent(button.isHighlighted ? 0.13 : 0.07).setFill()
                path.fill()
            }
        }
    }

    func isOverToolbar(_ location: CGPoint) -> Bool {
        guard !isHidden, mode == .hover else { return false }
        let point = convert(location, from: nil)
        return items.contains { $0.type == .card && $0.bounds.insetBy(dx: -3, dy: -6).contains(point) }
    }

    override func hitTest(_ point: NSPoint) -> NSView? {
        if isHidden { return nil }
        let hit = super.hitTest(point)
        return !modal && hit === self ? nil : hit
    }

    override func mouseDown(with event: NSEvent) {
        let p = convert(event.locationInWindow, from: nil)
        if !items.contains(where: { $0.type == .card && $0.bounds.contains(p) }) { close() }
        else if mode == .picker, items.last(where: { $0.type == .card })?.bounds.contains(p) != true { back() }
    }

    override func rightMouseDown(with event: NSEvent) { close() }

    private func back() {
        if mode == .picker, let message = surface?.client.messages?.first(where: { $0.id == messageID }) {
            mode = .context
            render(message, keyboard: true, restoring: true)
        } else { close() }
    }

    private func focusButton(_ i: Int, keyboard: Bool) {
        guard let button = buttons[i] as? MenuAction else { return }
        window?.makeFirstResponder(button)
        button.keyboard = keyboard
        needsDisplay = true
    }

    func key(_ event: NSEvent, from i: Int) -> Bool {
        let step = mode == .picker ? 6 : 1
        let next: Int
        switch event.keyCode {
        case 53: back(); return true
        case 36, 49, 76: buttons[i].performClick(nil); return true
        case 48: next = i + (event.modifierFlags.contains(.shift) ? -1 : 1)
        case 125: next = i + step
        case 126: next = i - step
        case 123: next = i - 1
        case 124: next = i + 1
        case 115: next = 0
        case 119: next = buttons.count-1
        default: return false
        }
        focusButton((next + buttons.count) % buttons.count, keyboard: true)
        return true
    }
}

private extension MessageRect {
    init(_ r: CGRect) { self.init(x: Float(r.minX), y: Float(r.minY), w: Float(r.width), h: Float(r.height)) }
}

private extension NSButton {
    var showsRing: Bool { window?.firstResponder === self && (self as? MenuAction)?.keyboard == true }
}

private final class MenuAction: NSButton {
    var keyboard = false
    private var menuView: MessageActions? { superview as? MessageActions }
    override var acceptsFirstResponder: Bool { true }

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        for area in trackingAreas where area.owner === self { removeTrackingArea(area) }
        addTrackingArea(NSTrackingArea(rect: .zero, options: [.inVisibleRect, .mouseEnteredAndExited, .activeInKeyWindow], owner: self))
    }

    override func mouseEntered(with event: NSEvent) {
        menuView?.hover = title
        menuView?.needsDisplay = true
    }

    override func mouseExited(with event: NSEvent) {
        if menuView?.hover == title { menuView?.hover = nil }
        menuView?.needsDisplay = true
    }

    override func keyDown(with event: NSEvent) {
        if menuView?.key(event, from: tag) != true { super.keyDown(with: event) }
    }
}
