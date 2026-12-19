import AppKit
#if SWIFT_PACKAGE
    import Display
#endif

/// The hover bar and both menu levels share the same Kit display list as Gallery.
public final class MessageActions: NSView, DisplayScene {
    public enum Mode: Int32 { case hover, context, picker }
    private enum Choice: Int32 { case react, copy, reply, picker, turn }
    private struct Presentation: Equatable {
        let mode: Mode
        let area, origin: CGRect
        let selected: UInt64
        let link, writable, details: Bool
    }

    weak var host: (any KitMessageHost)?
    private weak var previous: NSResponder?
    private var previousControl: NSUserInterfaceItemIdentifier?
    private var chatID: String?
    private var contextPoint: CGPoint?
    private var scrollOrigin = CGPoint.zero
    private var presentation: Presentation?
    private var link: URL?
    public let copyButton = KitCopyButton(frame: .zero)
    var noticeReset: Task<Void, Never>?
    weak var copyNotice: KitAnchoredTooltip?
    public var clipboard = { NSPasteboard.general }
    public private(set) var mode = Mode.hover
    public private(set) var messageID: String?
    public private(set) var items: [Command] = []
    public private(set) var controls: [Command] = []
    public var buttons: [NSButton] { subviews.compactMap { $0 as? NSButton } }
    public var modal: Bool { !isHidden && mode != .hover }
    public var ownsFocus: Bool { (window?.firstResponder as? NSView)?.superview === self }
    public var size: CGSize { bounds.size }
    public var light: Int32 { host?.messageLight ?? 1 }
    public var focus: String? { nil }
    public var hover: String?
    public var pressed: String? { buttons.first(where: \.isHighlighted)?.identifier?.rawValue }
    public override var isFlipped: Bool { true }

    public func identifier(_ item: Command) -> String {
        KitControlID(item.option, role: item.role, value: item.value).rawValue
    }
    public func text(_ item: Command) -> String { item.title }

    public override init(frame: CGRect) {
        super.init(frame: frame)
        isHidden = true
        setAccessibilityElement(true)
        setAccessibilityRole(.group)
    }

    public required init?(coder: NSCoder) { nil }

    @discardableResult
    public func show(_ id: String, in host: any KitMessageHost, at point: CGPoint?, link: URL? = nil, keyboard: Bool = false) -> Bool {
        if point == nil, !isHidden {
            if modal || ownsFocus { return false }
            if messageID == id { return true }
        }
        guard let view = host.messageScroll.documentView, let row = host.messageTarget(id) else { return false }
        if modal { close() }
        resetCopy()
        presentation = nil
        let entering = isHidden
        self.host = host
        previous = window?.firstResponder
        previousControl = (previous as? NSButton).flatMap { $0.isDescendant(of: view) ? $0.identifier : nil }
        chatID = host.messageScope
        messageID = id
        mode = point == nil ? .hover : .context
        contextPoint = point.map { CGPoint(x: $0.x - row.box.minX, y: $0.y - row.box.minY) }
        scrollOrigin = view.visibleRect.origin
        self.link = link
        isHidden = false
        reposition()
        guard !isHidden else { return false }
        if entering || modal { animateEntry() }
        if modal {
            host.messageScroll.cancelFollow()
            let target = keyboard ? controls.firstIndex { $0.semanticRole == .row } : 0
            if let target { focusButton(target, keyboard: keyboard) }
            host.messageMenuChanged()
        }
        return true
    }

    public func reposition() {
        guard !isHidden else { return }
        guard let host, let view = host.messageScroll.documentView,
            chatID == host.messageScope, !view.isHiddenOrHasHiddenAncestor,
            let messageID, let row = host.messageTarget(messageID),
            view.visibleRect.intersects(row.fullBounds),
            modal || view.visibleRect.origin == scrollOrigin
        else { return close() }
        frame = superview?.bounds ?? host.bounds
        let anchor = contextPoint.map { CGPoint(x: row.box.minX + $0.x, y: row.box.minY + $0.y) }
        let origin = anchor.map { CGRect(origin: convert($0, from: view), size: .zero) }
            ?? convert(row.box.intersects(view.visibleRect) ? row.box.intersection(view.visibleRect)
                : row.fullBounds.intersection(view.visibleRect), from: view)
        let area = modal ? bounds : convert(host.messageScroll.bounds, from: host.messageScroll)
        let writable = row.writable
        guard writable || mode == .context else { return close() }
        let next = Presentation(mode: mode, area: area, origin: origin,
            selected: row.selected, link: link != nil, writable: writable, details: row.viewTurn != nil)
        if next != presentation { render(next) }
    }

    private func render(_ next: Presentation) {
        presentation = next
        func populate() -> Int {
            Int(kit_message_actions(mode.rawValue, RectF(next.area), RectF(next.origin), next.selected,
                next.link ? 1 : 0, next.writable ? 1 : 0, next.details ? 1 : 0, &items, Int32(items.count)))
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
        var reusable = buttons.indexedForReuse()
        for (i, item) in controls.enumerated() {
            let id = identifier(item)
            let button = reusable.removeValue(forKey: id) ?? MessageActionButton(
                title: item.title, target: self, action: #selector(choose))
            button.identifier = NSUserInterfaceItemIdentifier(id)
            button.setAccessibilityIdentifier(id)
            button.title = item.title
            button.tag = i
            button.isBordered = false
            button.isTransparent = true
            button.focusRingType = .none
            button.frame = item.bounds
            button.toolTip = item.title
            if mode == .hover, item.option == Choice.copy.rawValue {
                placeCopyButton(on: button)
            }
            button.setAccessibilityLabel(item.title)
            if item.option == Choice.react.rawValue {
                button.setAccessibilityRole(.checkBox)
                button.setAccessibilityValue(item.selected != 0 ? 1 : 0)
            } else if item.option == Choice.picker.rawValue {
                button.setAccessibilityRole(.popUpButton)
            }
            if button.superview == nil { addSubview(button) }
        }
        for button in reusable.values { button.removeFromSuperview() }
        if let hover, reusable[hover] != nil { self.hover = nil }
        setAccessibilityLabel(mode == .picker ? "Add a reaction" : "Message actions")
        needsDisplay = true
    }

    @objc private func choose(_ sender: NSButton) {
        guard let host, sender.superview === self, controls.indices.contains(sender.tag),
            let messageID, let message = host.messageTarget(messageID),
            let choice = Choice(rawValue: controls[sender.tag].option) else { return close() }
        let item = controls[sender.tag]
        switch choice {
        case .picker:
            mode = .picker
            host.messageScroll.cancelFollow()
            reposition()
            focusButton(0, keyboard: (sender as? MessageActionButton)?.keyboard == true)
            animateEntry()
            host.messageMenuChanged()
        case .copy:
            let isLink = item.value == -1
            guard let text = isLink ? link?.absoluteString : message.text else { return close() }
            copyText(text, isLink: isLink, from: sender, in: host)
        case .turn:
            close()
            message.viewTurn?()
        case .reply:
            close()
            host.reply(to: messageID)
        case .react:
            close()
            if let emoji = kit_reaction(item.value) {
                host.react(to: messageID, emoji: String(cString: emoji))
            }
        }
    }

    public func close() {
        guard !isHidden else { return }
        let covered = modal
        let returnFocus = (covered || ownsFocus) && host?.messageScope == chatID
        isHidden = true
        resetCopy()
        cancelEntry()
        hover = nil
        if returnFocus, let host, let window {
            let original = previous as? NSView
            if let original, original.window === window, !original.isHiddenOrHasHiddenAncestor,
                window.makeFirstResponder(original) {
                // The original view still owns its selection and insertion point.
            } else { host.restoreMessageFocus(previousControl) }
        }
        for button in buttons { button.removeFromSuperview() }
        messageID = nil
        presentation = nil
        previous = nil
        previousControl = nil
        if covered { host?.messageMenuChanged() }
    }

    public override func draw(_ dirtyRect: NSRect) {
        if let context = NSGraphicsContext.current?.cgContext { drawContent(in: context) }
        drawFeedback()
    }

    public func isOverToolbar(_ location: CGPoint) -> Bool {
        guard !isHidden, mode == .hover, let origin = presentation?.origin else { return false }
        let point = convert(location, from: nil)
        return hoverHold(origin).contains { $0.contains(point) }
    }

    public override func hitTest(_ point: NSPoint) -> NSView? {
        if isHidden { return nil }
        let hit = super.hitTest(point)
        return !modal && hit === self ? nil : hit
    }

    public override func mouseDown(with event: NSEvent) {
        let point = convert(event.locationInWindow, from: nil)
        if !items.contains(where: { $0.type == .card && $0.bounds.contains(point) }) { close() }
        else if mode == .picker, items.last(where: { $0.type == .card })?.bounds.contains(point) != true { back(keyboard: false) }
    }

    public override func rightMouseDown(with event: NSEvent) {
        let point = convert(event.locationInWindow, from: nil)
        let insideMenu = items.contains { $0.type == .card && $0.bounds.contains(point) }
        let view = host?.messageScroll.documentView
        close()
        if !insideMenu, let view, let parent = view.superview, view.visibleRect.contains(view.convert(event.locationInWindow, from: nil)) {
            view.hitTest(parent.convert(event.locationInWindow, from: nil))?.rightMouseDown(with: event)
        }
    }

    public override func scrollWheel(with event: NSEvent) {
        let point = convert(event.locationInWindow, from: nil)
        guard let scroll = host?.messageScroll, convert(scroll.bounds, from: scroll).contains(point) else { return }
        close()
        scroll.scrollWheel(with: event)
    }

    func back(keyboard: Bool) {
        if mode == .picker {
            mode = .context
            reposition()
            if let index = controls.firstIndex(where: { $0.option == Choice.picker.rawValue }) {
                focusButton(index, keyboard: keyboard)
            }
        } else { close() }
    }

    func focusButton(_ i: Int, keyboard: Bool) {
        guard let command = controls.indices.contains(i) ? controls[i] : nil,
            let button = buttons.first(where: { $0.identifier?.rawValue == identifier(command) }) as? MessageActionButton
        else { return }
        button.keyboard = keyboard
        window?.makeFirstResponder(button)
        needsDisplay = true
    }
}

private extension RectF {
    init(_ r: CGRect) { self.init(x: Float(r.minX), y: Float(r.minY), w: Float(r.width), h: Float(r.height)) }
}
