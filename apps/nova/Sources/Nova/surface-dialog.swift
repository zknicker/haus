import AppKit

/// A transient in-window panel for native forms. It covers the surface so the page
/// underneath cannot take clicks, keeps Tab inside its own controls, and returns focus
/// to the control that opened it.
@MainActor class SurfaceDialog: SurfaceModal {
    let card = NSVisualEffectView()
    let heading = NSTextField(labelWithString: "")
    let status = NSTextField(wrappingLabelWithString: "")
    var cardSize = CGSize(width: 380, height: 168)

    override init(title: String) {
        super.init(title: title)
        wantsLayer = true
        layer?.backgroundColor = NSColor.black.withAlphaComponent(0.18).cgColor
        card.material = .popover
        card.blendingMode = .withinWindow
        card.state = .active
        card.wantsLayer = true
        card.layer?.cornerCurve = .continuous
        card.layer?.cornerRadius = 12
        card.layer?.masksToBounds = true
        heading.stringValue = title
        heading.font = .systemFont(ofSize: NSFont.systemFontSize + 2, weight: .semibold)
        heading.setAccessibilityRole(.staticText)
        status.textColor = .secondaryLabelColor
        status.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        status.isHidden = true
        card.addSubview(heading)
        card.addSubview(status)
        addSubview(card)
    }

    required init?(coder: NSCoder) { nil }

    /// Escape and Return arrive as field-editor commands while a text field has focus.
    func handled(_ selector: Selector, submit: () -> Void) -> Bool {
        switch selector {
        case #selector(NSResponder.cancelOperation(_:)), #selector(NSResponder.complete(_:)): dismiss()
        case #selector(NSResponder.insertNewline(_:)): submit()
        default: return false
        }
        return true
    }

    func show(_ message: String?) {
        guard status.isHidden != (message == nil) || status.stringValue != (message ?? "") else { return }
        status.stringValue = message ?? ""
        status.isHidden = message == nil
        if let message {
            NSAccessibility.post(element: self, notification: .announcementRequested,
                userInfo: [.announcement: message, .priority: NSAccessibilityPriorityLevel.high.rawValue])
        }
    }

    override func layout() {
        super.layout()
        card.frame = CGRect(
            x: ((bounds.width - cardSize.width) / 2).rounded(),
            y: max(24, ((bounds.height - cardSize.height) / 3).rounded()),
            width: cardSize.width, height: cardSize.height)
        heading.frame = CGRect(x: 20, y: cardSize.height - 40, width: cardSize.width - 40, height: 22)
    }

    override func mouseDown(with event: NSEvent) {
        if !card.frame.contains(convert(event.locationInWindow, from: nil)) { dismiss() }
    }

    override func accessibilityChildren() -> [Any]? { NSAccessibility.unignoredChildren(from: card.subviews) }

    func button(_ title: String, _ action: Selector, key: String = "") -> NSButton {
        let button = DialogButton(title: title, target: self, action: action)
        button.bezelStyle = .push
        button.keyEquivalent = key
        button.identifier = .init("dialog." + title.lowercased())
        button.setAccessibilityIdentifier(button.identifier?.rawValue)
        card.addSubview(button)
        return button
    }
}

private final class DialogButton: NSButton {
    override var acceptsFirstResponder: Bool { isEnabled }
    override var canBecomeKeyView: Bool { isEnabled && !isHiddenOrHasHiddenAncestor }
}
