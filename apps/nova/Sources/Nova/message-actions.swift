import AppKit
import Bridge
import Display
import HausKit
import HausModels

/// The hover bar and both menu levels share the same Kit display list as Gallery.
final class MessageActions: NSView, DisplayScene {
    enum Mode: Int32 { case hover, context, picker }
    private enum Choice: Int32 { case react, copy, reply, picker }
    private struct Presentation: Equatable {
        let mode: Mode
        let area, origin: CGRect
        let selected: UInt64
        let link, writable: Bool
    }

    private weak var surface: Surface?
    private weak var previous: NSResponder?
    private var previousControl: NSUserInterfaceItemIdentifier?
    private var chatID: String?
    private var contextPoint: CGPoint?
    private var scrollOrigin = CGPoint.zero
    private var presentation: Presentation?
    private var link: URL?
    var clipboard = { NSPasteboard.general }
    private(set) var mode = Mode.hover
    private(set) var messageID: String?
    private(set) var items: [Command] = []
    private(set) var controls: [Command] = []
    var buttons: [NSButton] { subviews.compactMap { $0 as? NSButton } }
    var modal: Bool { !isHidden && mode != .hover }
    var ownsFocus: Bool { (window?.firstResponder as? NSView)?.superview === self }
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
        setAccessibilityElement(true)
        setAccessibilityRole(.group)
    }

    required init?(coder: NSCoder) { nil }

    @discardableResult
    func show(_ row: MessageRow, in surface: Surface, at point: CGPoint?, keyboard: Bool = false) -> Bool {
        guard row.message.posted != nil, surface.commands.isHidden, surface.viewer.isHidden else { return false }
        if point == nil, !isHidden {
            if modal || ownsFocus { return false }
            if messageID == row.message.id { return true }
        }
        if modal { close() }
        let view = surface.transcript.view
        self.surface = surface
        previous = window?.firstResponder
        if let button = previous as? NSButton, button.isDescendant(of: view) {
            previousControl = button.identifier
        } else { previousControl = nil }
        chatID = surface.client.chatID
        frame = surface.bounds
        messageID = row.message.id
        mode = point == nil ? .hover : .context
        contextPoint = point.map { CGPoint(x: $0.x - row.box.minX, y: $0.y - row.box.minY) }
        scrollOrigin = view.visibleRect.origin
        link = keyboard ? view.messageLink(at: view.selectedRange().location, in: row.range)
            : point.flatMap { view.messageLink(at: $0, in: row.range) }
        isHidden = false
        reposition(in: surface)
        if modal {
            surface.transcript.motion.cancel()
            let target = keyboard ? controls.firstIndex { $0.semanticRole == .row } : 0
            if let target { focusButton(target, keyboard: keyboard) }
            surface.viewportChanged()
        }
        return !isHidden
    }

    func reposition(in surface: Surface) {
        guard !isHidden else { return }
        let view = surface.transcript.view
        guard chatID == surface.client.chatID, !view.isHiddenOrHasHiddenAncestor,
            let row = surface.transcript.rows.first(where: { $0.message.id == messageID }),
            view.visibleRect.intersects(row.fullBounds), let message = row.message.posted,
            modal || view.visibleRect.origin == scrollOrigin
        else { return close() }
        frame = surface.bounds
        let anchor = contextPoint.map { CGPoint(x: row.box.minX + $0.x, y: row.box.minY + $0.y) }
        let origin = anchor.map { CGRect(origin: convert($0, from: view), size: .zero) }
            ?? convert(row.box.intersects(view.visibleRect) ? row.box.intersection(view.visibleRect)
                : row.fullBounds.intersection(view.visibleRect), from: view)
        let area = modal ? bounds : surface.transcript.scroll.frame
        let writable = surface.client.selected?.isReadOnly != true
        guard writable || mode == .context else { return close() }
        let next = Presentation(mode: mode, area: area, origin: origin,
            selected: selectedReactions(message, viewer: surface.client.viewerID), link: link != nil, writable: writable)
        if next != presentation { render(next) }
    }

    private func render(_ next: Presentation) {
        let focus = window?.firstResponder as? MessageActionButton
        let preserve = ownsFocus && next.mode == presentation?.mode ? focus?.title : nil
        presentation = next
        func populate() -> Int {
            Int(nova_message_actions(mode.rawValue, MessageRect(next.area), MessageRect(next.origin), next.selected,
                next.link ? 1 : 0, next.writable ? 1 : 0, &items, Int32(items.count)))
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
        let old = Dictionary(uniqueKeysWithValues: buttons.map { ($0.title, $0) })
        for (i, item) in controls.enumerated() {
            let button = old[item.title] ?? MessageActionButton(title: item.title, target: self, action: #selector(choose))
            button.tag = i
            button.isBordered = false
            button.isTransparent = true
            button.focusRingType = .none
            button.frame = item.bounds
            button.toolTip = item.title
            button.setAccessibilityLabel(item.title)
            if item.option == Choice.react.rawValue {
                button.setAccessibilityRole(.checkBox)
                button.setAccessibilityValue(item.selected != 0 ? 1 : 0)
            } else if item.option == Choice.picker.rawValue {
                button.setAccessibilityRole(.popUpButton)
            }
            if button.superview == nil { addSubview(button) }
        }
        for button in old.values where !controls.contains(where: { $0.title == button.title }) {
            button.removeFromSuperview()
        }
        hover = nil
        setAccessibilityLabel(mode == .picker ? "Add a reaction" : "Message actions")
        if let preserve, let index = controls.firstIndex(where: { $0.title == preserve }) {
            focusButton(index, keyboard: focus?.keyboard == true)
        }
        needsDisplay = true
    }

    @objc private func choose(_ sender: NSButton) {
        guard let surface, sender.superview === self, controls.indices.contains(sender.tag),
            let message = surface.client.messages?.first(where: { $0.id == messageID }),
            let choice = Choice(rawValue: controls[sender.tag].option) else { return close() }
        let item = controls[sender.tag]
        switch choice {
        case .picker:
            mode = .picker
            surface.transcript.motion.cancel()
            reposition(in: surface)
            focusButton(0, keyboard: (sender as? MessageActionButton)?.keyboard == true)
            surface.viewportChanged()
        case .copy:
            let text = item.value == -1 ? link?.absoluteString : message.content
            close()
            guard let text else { return }
            let board = clipboard()
            board.clearContents()
            board.setString(text, forType: .string)
        case .reply:
            close()
            surface.client.beginReply(to: message.id)
            surface.focusComposer()
        case .react:
            close()
            if let emoji = nova_reaction(item.value) {
                surface.client.toggleReaction(messageID: message.id, emoji: String(cString: emoji))
            }
        }
    }

    func close() {
        guard !isHidden else { return }
        let covered = modal
        let returnFocus = (covered || ownsFocus) && surface?.client.chatID == chatID
        isHidden = true
        if returnFocus, let surface, let window {
            let original = previous as? NSView
            if let original, original.window === window, !original.isHiddenOrHasHiddenAncestor,
                window.makeFirstResponder(original) {
                // The original view still owns its selection and insertion point.
            } else if let previousControl, let replacement = surface.transcript.control(previousControl) {
                window.makeFirstResponder(replacement)
            } else if !surface.transcript.view.isHiddenOrHasHiddenAncestor {
                window.makeFirstResponder(surface.transcript.view)
            } else { surface.focusComposer() }
        }
        for button in buttons { button.removeFromSuperview() }
        messageID = nil
        presentation = nil
        previous = nil
        previousControl = nil
        if covered { surface?.viewportChanged() }
    }

    override func draw(_ dirtyRect: NSRect) {
        if let context = NSGraphicsContext.current?.cgContext { drawContent(in: context) }
        let colors = Palette(self)
        for case let button as MessageActionButton in buttons where button.showsRing || hover == button.title || button.isHighlighted {
            let control = controls[button.tag]
            let path = KitCorners.path(button.frame, radius: CGFloat(control.radius), round: control.curve == 1)
            if hover == button.title || button.isHighlighted {
                colors[.text].withAlphaComponent(button.isHighlighted ? 0.13 : 0.07).setFill()
                path.fill()
            }
            if button.showsRing {
                colors[.focus].setStroke()
                path.lineWidth = 2
                path.stroke()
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
        let point = convert(event.locationInWindow, from: nil)
        if !items.contains(where: { $0.type == .card && $0.bounds.contains(point) }) { close() }
        else if mode == .picker, items.last(where: { $0.type == .card })?.bounds.contains(point) != true { back(keyboard: false) }
    }

    override func rightMouseDown(with event: NSEvent) {
        let point = convert(event.locationInWindow, from: nil)
        let insideMenu = items.contains { $0.type == .card && $0.bounds.contains(point) }
        let view = surface?.transcript.view
        close()
        if !insideMenu, let view, view.visibleRect.contains(view.convert(event.locationInWindow, from: nil)) {
            view.rightMouseDown(with: event)
        }
    }

    override func scrollWheel(with event: NSEvent) {
        let point = convert(event.locationInWindow, from: nil)
        guard let scroll = surface?.transcript.scroll, scroll.frame.contains(point) else { return }
        close()
        scroll.scrollWheel(with: event)
    }

    func back(keyboard: Bool) {
        if mode == .picker, let surface {
            mode = .context
            reposition(in: surface)
            if let index = controls.firstIndex(where: { $0.option == Choice.picker.rawValue }) {
                focusButton(index, keyboard: keyboard)
            }
        } else { close() }
    }

    func focusButton(_ i: Int, keyboard: Bool) {
        guard let command = controls.indices.contains(i) ? controls[i] : nil,
            let button = buttons.first(where: { $0.title == command.title }) as? MessageActionButton else { return }
        button.keyboard = keyboard
        window?.makeFirstResponder(button)
        needsDisplay = true
    }
}

private extension MessageRect {
    init(_ r: CGRect) { self.init(x: Float(r.minX), y: Float(r.minY), w: Float(r.width), h: Float(r.height)) }
}

@MainActor private func selectedReactions(_ message: ChatMessage, viewer: String?) -> UInt64 {
    let own = Set(message.reactions.filter { group in
        group.actors.contains { $0.kind == .human && $0.id == viewer }
    }.map(\.emoji))
    guard !own.isEmpty else { return 0 }
    var selected: UInt64 = 0
    for index in 0..<64 {
        guard let glyph = nova_reaction(Int32(index)) else { break }
        if own.contains(String(cString: glyph)) { selected |= 1 << index }
    }
    return selected
}
