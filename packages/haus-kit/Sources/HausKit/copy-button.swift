import AppKit

/// The face and feedback of ui.copy_button. The original target retains input, focus and accessibility.
@MainActor public final class KitCopyButton: NSView {
    private var palette: Palette?
    private var reset: Task<Void, Never>?
    private var start: CGFloat = 0
    private var elapsed: CGFloat = 0
    public private(set) var progress: CGFloat = 0
    public var copied: Bool { reset != nil }
    public var animating: Bool { progress != (copied ? 1 : 0) }
    public var motionAllowed: () -> Bool = { false }
    public var changed: () -> Void = {}

    public func place(in parent: NSView, at box: CGRect, palette: Palette) {
        if superview !== parent {
            setAccessibilityElement(false)
            parent.addSubview(self)
        }
        self.palette = palette
        frame = box
        needsDisplay = true
    }

    public override func hitTest(_ point: NSPoint) -> NSView? { nil }

    @discardableResult public func copyText(_ text: String, to board: NSPasteboard, success: String = "Copied") -> Bool {
        board.clearContents()
        let written = board.setString(text, forType: .string)
        NSAccessibility.post(element: superview ?? self, notification: .announcementRequested, userInfo: [
            .announcement: written ? success : "Could not copy", .priority: NSAccessibilityPriorityLevel.medium.rawValue,
        ])
        let repeatPress = copied
        reset?.cancel()
        reset = nil
        if written {
            reset = Task { [weak self] in
                try? await Task.sleep(for: .seconds(2))
                guard !Task.isCancelled, let self else { return }
                reset = nil
                transition()
            }
        }
        if !written || !repeatPress { transition() }
        return written
    }

    public func clear() {
        reset?.cancel()
        reset = nil
        progress = 0
        needsDisplay = true
    }

    private func transition() {
        start = progress
        elapsed = 0
        if !motionAllowed() { advance(by: 0.3) }
        changed()
    }

    /// Critically damped like HeroUI Pro's 300 ms, zero-bounce Copy transition.
    public func advance(by seconds: CGFloat) {
        guard animating else { return }
        elapsed += seconds
        let t = min(1, elapsed / 0.3)
        let x = 9.23 * t  // 99.9% settled after one duration.
        let end: CGFloat = copied ? 1 : 0
        progress = t == 1 ? end : end + (start - end) * (1 + x) * exp(-x)
        needsDisplay = true
    }

    public override func draw(_ dirtyRect: NSRect) {
        guard let palette else { return }
        func glyph(_ symbol: String, _ ink: Theme.Ink, _ amount: CGFloat) {
            guard amount > 0 else { return }
            let image = Raster.symbol(symbol, size: 16, ink: palette[ink])
            let scale = (0.25 + 0.75 * amount) * min(1, bounds.width/image.size.width, bounds.height/image.size.height)
            let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
            let box = CGRect(x: bounds.midX - size.width/2, y: bounds.midY - size.height/2,
                             width: size.width, height: size.height)
            if amount == 1 {
                image.draw(in: box)
            } else if let context = NSGraphicsContext.current?.cgContext {
                // Draw only the soft shadow of the offscreen glyph, keeping the rest of the toolbar crisp.
                let offset = bounds.width * 2
                context.saveGState()
                context.clip(to: bounds)
                context.setShadow(offset: CGSize(width: offset, height: 0), blur: 4 * (1 - amount), color: palette[ink].cgColor)
                image.draw(in: box.offsetBy(dx: -offset, dy: 0), from: .zero, operation: .sourceOver, fraction: amount)
                context.restoreGState()
            }
        }
        glyph("square.on.square", .muted, 1 - progress)
        glyph("checkmark", .success_text, progress)
    }
}
