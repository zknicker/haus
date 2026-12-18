import AppKit

// This button floats above TextKit. Revealing it never changes the reading viewport.
public final class KitLatestMessageButton: NSButton {
    private var resting = NSColor.controlBackgroundColor
    private var hover = NSColor.controlBackgroundColor
    private var inside = false
    private var tracking: NSTrackingArea?

    public init() {
        super.init(frame: .zero)
        image = NSImage(systemSymbolName: "arrow.down", accessibilityDescription: nil)?
            .withSymbolConfiguration(.init(pointSize: 11, weight: .semibold))
        imagePosition = .imageOnly
        isBordered = false
        toolTip = "Jump to latest message"
        setAccessibilityLabel(toolTip)
        isHidden = true
    }

    required init?(coder: NSCoder) { nil }

    public func apply(_ palette: Palette) {
        resting = palette[.raised]
        hover = palette[.default_hover]
        contentTintColor = palette[.text]
        needsDisplay = true
    }

    private var shown = false

    public func show(_ visible: Bool, animated: Bool) {
        let animate = animated && window?.isVisible == true && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        guard visible != shown || (!animate && !visible && !isHidden) else { return }
        shown = visible
        isEnabled = visible
        setAccessibilityElement(visible)
        if !visible { inside = false }
        guard animate else {
            layer?.removeAllAnimations()
            isHidden = !visible
            return
        }
        wantsLayer = true
        isHidden = false
        guard let layer else { return }
        let delta = bounds.height * (isFlipped ? 1 : -1)
        let end = CATransform3DScale(CATransform3DMakeTranslation(0, delta, 0), 0.95, 0.95, 1)
        let current = layer.animation(forKey: "jump") == nil ? nil : layer.presentation()
        let opacity = CABasicAnimation(keyPath: "opacity")
        opacity.fromValue = current?.opacity ?? (visible ? 0 : 1)
        opacity.toValue = visible ? 1 : 0
        let move = CABasicAnimation(keyPath: "transform")
        move.fromValue = NSValue(caTransform3D: current?.transform ?? (visible ? end : CATransform3DIdentity))
        move.toValue = NSValue(caTransform3D: visible ? CATransform3DIdentity : end)
        let group = CAAnimationGroup()
        group.duration = visible ? 0.2 : 0.4
        group.timingFunction = visible ? CAMediaTimingFunction(controlPoints: 0.23, 1, 0.32, 1)
            : CAMediaTimingFunction(controlPoints: 0.7, 0, 0.84, 0)
        opacity.duration = group.duration
        move.duration = group.duration
        group.animations = [opacity, move]
        CATransaction.begin()
        CATransaction.setCompletionBlock { [weak self] in
            MainActor.assumeIsolated {
                if let self, !self.shown { self.isHidden = true }
            }
        }
        layer.add(group, forKey: "jump")
        CATransaction.commit()
    }

    public override func hitTest(_ point: NSPoint) -> NSView? { shown ? super.hitTest(point) : nil }

    public override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let tracking { removeTrackingArea(tracking) }
        let area = NSTrackingArea(rect: .zero, options: [.activeInKeyWindow, .mouseEnteredAndExited, .inVisibleRect], owner: self)
        addTrackingArea(area)
        tracking = area
    }

    public override func mouseEntered(with event: NSEvent) { inside = true; needsDisplay = true }
    public override func mouseExited(with event: NSEvent) { inside = false; needsDisplay = true }

    public override func draw(_ dirtyRect: NSRect) {
        (inside || isHighlighted ? hover : resting).setFill()
        NSBezierPath(ovalIn: bounds).fill()
        super.draw(dirtyRect)
    }
}
