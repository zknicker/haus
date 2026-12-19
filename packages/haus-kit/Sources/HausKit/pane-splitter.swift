import AppKit

#if SWIFT_PACKAGE
    import Display
#endif

/// AppKit input and accessibility for the divider in an Odin split layout.
@MainActor public final class KitPaneSplitter: NSControl {
    public enum Focus { case unfocused, pointer, keyboard }

    public var onResize: ((CGFloat, _ viaKeyboard: Bool) -> Void)?
    public var onFocusChange: ((Focus) -> Void)?
    public var onTab: ((Bool) -> Void)?
    public var isUncovered: (() -> Bool)?

    private var position: CGFloat = 0
    private var limits: ClosedRange<CGFloat> = 0...0
    private var dragOffset: CGFloat?
    private let step: CGFloat = 16

    public init() {
        super.init(frame: .zero)
        isHidden = true
        setAccessibilityRole(.splitter)
        setAccessibilityOrientation(.vertical)
    }

    public required init?(coder: NSCoder) { nil }

    public static func layout(in items: [Command], matching accepts: (Command) -> Bool = { _ in true })
        -> (target: Command, range: CGRect)?
    {
        for i in items.indices where items[i].type == .splitRange && items.indices.contains(i + 1) {
            let target = items[i + 1]
            if target.semanticRole == .splitter && accepts(target) { return (target, items[i].bounds) }
        }
        return nil
    }

    public func update(target: Command, range: CGRect) {
        let next = target.bounds.midX - 0.5
        let changed = !isHidden && position != next
        position = next
        limits = range.minX...range.maxX
        frame = target.bounds
        setAccessibilityLabel(target.title)
        isHidden = false
        window?.invalidateCursorRects(for: self)
        if changed { NSAccessibility.post(element: self, notification: .valueChanged) }
    }

    public func conceal() {
        dragOffset = nil
        isHidden = true
    }

    private var available: Bool {
        isEnabled && !isHiddenOrHasHiddenAncestor && (isUncovered?() ?? true)
    }

    public override var acceptsFirstResponder: Bool { available }

    public override func becomeFirstResponder() -> Bool {
        guard available, super.becomeFirstResponder() else { return false }
        onFocusChange?(dragOffset != nil || NSApp.currentEvent?.type == .leftMouseDown ? .pointer : .keyboard)
        return true
    }

    public override func resignFirstResponder() -> Bool {
        guard super.resignFirstResponder() else { return false }
        dragOffset = nil
        onFocusChange?(.unfocused)
        return true
    }

    public override func hitTest(_ point: NSPoint) -> NSView? {
        available ? super.hitTest(point) : nil
    }

    public override func resetCursorRects() {
        if available { addCursorRect(bounds, cursor: .resizeLeftRight) }
    }

    public override func mouseDown(with event: NSEvent) {
        guard available, let superview else { return }
        dragOffset = position - superview.convert(event.locationInWindow, from: nil).x
        if window?.firstResponder === self { onFocusChange?(.pointer) }
        else { window?.makeFirstResponder(self) }
    }

    public override func mouseDragged(with event: NSEvent) {
        guard let superview, let dragOffset else { return }
        resize(to: superview.convert(event.locationInWindow, from: nil).x + dragOffset)
    }

    public override func mouseUp(with event: NSEvent) { dragOffset = nil }

    public override func keyDown(with event: NSEvent) {
        guard available, event.modifierFlags.intersection([.command, .control, .option]).isEmpty else {
            return super.keyDown(with: event)
        }
        switch event.keyCode {
        case 48:
            let backwards = event.modifierFlags.contains(.shift)
            if let onTab { onTab(backwards) }
            else if backwards { window?.selectPreviousKeyView(self) }
            else { window?.selectNextKeyView(self) }
        case 123: resize(to: position - step, viaKeyboard: true)
        case 124: resize(to: position + step, viaKeyboard: true)
        case 115: resize(to: limits.lowerBound, viaKeyboard: true)
        case 119: resize(to: limits.upperBound, viaKeyboard: true)
        default: super.keyDown(with: event)
        }
    }

    public override func isAccessibilityElement() -> Bool { available }
    public override func isAccessibilityEnabled() -> Bool { available }
    public override func accessibilityValue() -> Any? { NSNumber(value: Double(position)) }
    public override func accessibilityMinValue() -> Any? { NSNumber(value: Double(limits.lowerBound)) }
    public override func accessibilityMaxValue() -> Any? { NSNumber(value: Double(limits.upperBound)) }

    public override func setAccessibilityValue(_ value: Any?) {
        if let value = value as? NSNumber { resize(to: CGFloat(value.doubleValue)) }
    }

    public override func accessibilityPerformIncrement() -> Bool { resize(to: position + step) }
    public override func accessibilityPerformDecrement() -> Bool { resize(to: position - step) }

    @discardableResult private func resize(to requested: CGFloat, viaKeyboard: Bool = false) -> Bool {
        guard available, requested.isFinite, let onResize else { return false }
        let next = min(limits.upperBound, max(limits.lowerBound, requested))
        let previous = position
        guard next != previous else {
            if viaKeyboard { onFocusChange?(.keyboard) }
            return false
        }
        onResize(next, viaKeyboard)
        return position != previous
    }
}
