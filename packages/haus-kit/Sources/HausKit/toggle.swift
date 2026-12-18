import AppKit

/// AppKit owns the switch: mouse tracking and cancellation, Space, and accessibility press.
/// The host draws the visual. The cell is the only accessibility element: check box, label,
/// numeric value and enabled state. The host owns the canonical state and projects it back
/// with `update` from inside `onActivate`.
@MainActor public final class KitToggle: NSButton {
    public var onActivate: (() -> Void)?
    public var onFocus: ((Bool, Bool) -> Void)?
    public var onTab: ((Bool) -> Void)?
    public var onHover: ((Bool) -> Void)?
    public var onPress: ((Bool) -> Void)?

    private var selected = false
    private var pressed = false
    private var tracking: NSTrackingArea?

    public override class var cellClass: AnyClass? {
        get { KitToggleCell.self }
        set {}
    }

    public init(label: String) {
        super.init(frame: .zero)
        setButtonType(.switch)
        allowsMixedState = false
        title = ""
        imagePosition = .noImage
        isBordered = false
        isTransparent = true
        focusRingType = .none
        cell?.setAccessibilityLabel(label)
        target = self
        action = #selector(activated)
    }

    public required init?(coder: NSCoder) { nil }

    public func update(selected: Bool, enabled: Bool) {
        self.selected = selected
        project()
        if isEnabled != enabled { isEnabled = enabled }
        if !enabled { setPressed(false) }
    }

    fileprivate func setPressed(_ value: Bool) {
        guard pressed != value else { return }
        pressed = value
        onPress?(value)
    }

    /// AppKit flips the state before it sends the action. The host value always wins.
    private func project() {
        let next: NSControl.StateValue = selected ? .on : .off
        if state != next { state = next }
    }

    public override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let tracking { removeTrackingArea(tracking) }
        let area = NSTrackingArea(
            rect: .zero, options: [.activeInKeyWindow, .mouseEnteredAndExited, .inVisibleRect], owner: self)
        addTrackingArea(area)
        tracking = area
    }

    public override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        if window == nil { setPressed(false) }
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

    public override func highlight(_ flag: Bool) {
        super.highlight(flag)
        setPressed(flag)
    }

    public override func mouseDown(with event: NSEvent) {
        // A disabled or hidden button must not enter AppKit's tracking loop.
        guard isEnabled, !isHiddenOrHasHiddenAncestor else { return }
        if window?.firstResponder === self { onFocus?(true, false) }
        super.mouseDown(with: event)
        setPressed(false)
    }

    public override func keyDown(with event: NSEvent) {
        let plain = event.modifierFlags.intersection([.command, .control, .option]).isEmpty
        if let onTab, event.keyCode == 48, plain {
            onTab(event.modifierFlags.contains(.shift))
            return
        }
        if event.keyCode == 53, plain, let next = nextResponder,
            next.tryToPerform(#selector(NSResponder.cancelOperation(_:)), with: nil) { return }
        onFocus?(true, true)
        if event.keyCode == 36 || event.keyCode == 76, plain {
            // Return is one native click; auto-repeat never re-activates.
            if !event.isARepeat, isEnabled, !isHiddenOrHasHiddenAncestor { performClick(nil) }
            return
        }
        super.keyDown(with: event)
    }

    @objc private func activated() {
        defer { project() }
        guard isEnabled, !isHiddenOrHasHiddenAncestor else { return }
        onActivate?()
    }
}

@MainActor private final class KitToggleCell: NSButtonCell {
    /// One native click through the control's action; false when it cannot act.
    override func accessibilityPerformPress() -> Bool {
        guard let toggle = controlView as? KitToggle, toggle.window != nil, toggle.isEnabled,
            !toggle.isHiddenOrHasHiddenAncestor else { return false }
        toggle.performClick(nil)
        return true
    }

    override var isHighlighted: Bool {
        didSet { (controlView as? KitToggle)?.setPressed(isHighlighted) }
    }

    override func highlight(_ flag: Bool, withFrame cellFrame: NSRect, in controlView: NSView) {
        super.highlight(flag, withFrame: cellFrame, in: controlView)
        (controlView as? KitToggle)?.setPressed(flag)
    }
}
