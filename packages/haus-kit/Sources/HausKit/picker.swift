import AppKit

/// AppKit owns the popup and its accessibility. The host draws the closed control.
@MainActor public final class KitPicker: NSPopUpButton {
    public struct Option: Equatable {
        public let id: String
        public let title: String
        public let enabled: Bool

        public init(id: String, title: String, enabled: Bool = true) {
            self.id = id
            self.title = title
            self.enabled = enabled
        }
    }

    public var onChange: ((String) -> Void)?
    public var onFocus: ((Bool, Bool) -> Void)?
    public var onHover: ((Bool) -> Void)?
    public var onTab: ((Bool) -> Void)?
    public var selectedID: String? { selectedItem?.representedObject as? String }

    private var options: [Option] = []
    private var committedID: String?
    private var tracking: NSTrackingArea?

    public init(label: String) {
        super.init(frame: .zero, pullsDown: false)
        isBordered = false
        isTransparent = true
        focusRingType = .none
        (cell as? NSPopUpButtonCell)?.arrowPosition = .noArrow
        cell?.setAccessibilityLabel(label)
        autoenablesItems = false
        target = self
        action = #selector(picked)
    }

    public required init?(coder: NSCoder) { nil }

    public func update(options: [Option], selectedID: String?, enabled: Bool) {
        if self.options != options {
            let next = NSMenu()
            next.autoenablesItems = false
            for option in options {
                let item = next.addItem(withTitle: option.title, action: nil, keyEquivalent: "")
                item.representedObject = option.id
                item.isEnabled = option.enabled
            }
            menu = next
            self.options = options
        }
        select(itemArray.first { ($0.representedObject as? String) == selectedID })
        committedID = selectedID
        isEnabled = enabled && options.contains(where: \.enabled)
    }

    public override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let tracking { removeTrackingArea(tracking) }
        let area = NSTrackingArea(
            rect: .zero, options: [.activeInKeyWindow, .mouseEnteredAndExited, .inVisibleRect], owner: self)
        addTrackingArea(area)
        tracking = area
    }

    public override func mouseEntered(with event: NSEvent) { onHover?(isEnabled) }
    public override func mouseExited(with event: NSEvent) { onHover?(false) }

    public override func becomeFirstResponder() -> Bool {
        guard super.becomeFirstResponder() else { return false }
        onFocus?(true, NSApp.currentEvent?.type != .leftMouseDown)
        return true
    }

    public override func resignFirstResponder() -> Bool {
        guard super.resignFirstResponder() else { return false }
        onFocus?(false, false)
        return true
    }

    public override func mouseDown(with event: NSEvent) {
        if isEnabled, window?.firstResponder === self { onFocus?(true, false) }
        super.mouseDown(with: event)
    }

    public override func keyDown(with event: NSEvent) {
        if let onTab, event.keyCode == 48, event.modifierFlags.intersection([.command, .control, .option]).isEmpty {
            onTab(event.modifierFlags.contains(.shift))
            return
        }
        onFocus?(true, true)
        super.keyDown(with: event)
    }

    @objc private func picked() {
        guard isEnabled, !isHiddenOrHasHiddenAncestor, let id = selectedID, id != committedID,
            selectedItem?.isEnabled == true else { return }
        committedID = id
        onChange?(id)
    }
}
