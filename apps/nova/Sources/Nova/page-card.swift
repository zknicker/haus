import AppKit
import HausKit
import NovaClient

/// A page fence in the transcript: a compact card that opens the Drive page beside the chat.
final class PageCard: NSButton {
    let page: PageFence
    let authorAgentID: String?
    var palette: Palette? { didSet { needsDisplay = true } }
    private var hovering = false { didSet { needsDisplay = true } }

    init(page: PageFence, authorAgentID: String?) {
        self.page = page
        self.authorAgentID = authorAgentID
        super.init(frame: .zero)
        title = page.displayTitle
        isBordered = false
        bezelStyle = .regularSquare
        focusRingType = .default
        setButtonType(.momentaryChange)
        toolTip = page.detail
        setAccessibilityRole(.button)
        setAccessibilityLabel("Open " + page.displayTitle)
        setAccessibilityHelp(page.detail)
        addTrackingArea(NSTrackingArea(rect: .zero, options: [.mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect],
            owner: self, userInfo: nil))
    }

    required init?(coder: NSCoder) { fatalError("No storyboard") }

    override var acceptsFirstResponder: Bool { isEnabled }
    override var canBecomeKeyView: Bool { isEnabled && !isHiddenOrHasHiddenAncestor }
    override var focusRingMaskBounds: NSRect { bounds }
    override func drawFocusRingMask() { shape.fill() }
    override func mouseEntered(with event: NSEvent) { hovering = true }
    override func mouseExited(with event: NSEvent) { hovering = false }
    override func resetCursorRects() { addCursorRect(bounds, cursor: .pointingHand) }

    override func keyDown(with event: NSEvent) {
        if event.keyCode == 36 || event.keyCode == 76 { performClick(nil) } else { super.keyDown(with: event) }
    }

    override func draw(_ dirtyRect: NSRect) {
        guard let palette else { return }
        (hovering || isHighlighted ? palette[.raised] : palette[.surface]).setFill()
        shape.fill()
        palette[.line].setStroke()
        let border = KitCorners.path(bounds.insetBy(dx: 0.5, dy: 0.5), radius: radius - 0.5)
        border.lineWidth = 1
        border.stroke()
        let icon = CGRect(x: 12, y: bounds.midY - 16, width: 32, height: 32)
        palette[.raised].setFill()
        KitCorners.path(icon, radius: KitMetrics.radius).fill()
        symbol("doc.richtext", size: 14, color: palette[.muted], center: CGPoint(x: icon.midX, y: icon.midY))
        let left = icon.maxX + 10
        let width = bounds.width - left - 32
        let style = NSMutableParagraphStyle()
        style.lineBreakMode = .byTruncatingTail
        (page.displayTitle as NSString).draw(in: CGRect(x: left, y: bounds.midY - 18, width: width, height: 18), withAttributes: [
            .font: NSFont.systemFont(ofSize: 13, weight: .medium), .foregroundColor: palette[.text], .paragraphStyle: style,
        ])
        (page.detail as NSString).draw(in: CGRect(x: left, y: bounds.midY + 1, width: width, height: 16), withAttributes: [
            .font: NSFont.systemFont(ofSize: 12), .foregroundColor: palette[.muted], .paragraphStyle: style,
        ])
        symbol("chevron.right", size: 11, color: palette[.muted], center: CGPoint(x: bounds.maxX - 18, y: bounds.midY))
    }

    private func symbol(_ name: String, size: CGFloat, color: NSColor, center: CGPoint) {
        let config = NSImage.SymbolConfiguration(pointSize: size, weight: .regular)
            .applying(.init(paletteColors: [color]))
        guard let image = NSImage(systemSymbolName: name, accessibilityDescription: nil)?
            .withSymbolConfiguration(config) else { return }
        let rect = CGRect(x: center.x - image.size.width / 2, y: center.y - image.size.height / 2,
            width: image.size.width, height: image.size.height)
        image.draw(in: rect, from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
    }

    override var isFlipped: Bool { true }

    private var radius: CGFloat { KitMetrics.radius * 1.5 }
    private var shape: NSBezierPath { KitCorners.path(bounds, radius: radius) }
}
