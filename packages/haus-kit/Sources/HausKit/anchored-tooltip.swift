import AppKit

@MainActor public final class KitAnchoredTooltip: NSView {
    private let font: NSFont
    private let fill: NSColor
    private let ink: NSColor
    private let title: String
    private let portrait: NSImage?
    private(set) var placementAnchor: CGPoint = .zero
    private(set) var appearsBelow = false

    public init(_ title: String, palette: Palette, portrait: NSImage? = nil) {
        self.portrait = portrait
        self.title = title
        font = palette.fonts[1]
        fill = palette[.tooltip]
        ink = palette[.tooltip_text]
        super.init(frame: .zero)
        setAccessibilityElement(false)
    }

    public required init?(coder: NSCoder) { nil }
    public override var isFlipped: Bool { true }
    public override func hitTest(_ point: NSPoint) -> NSView? { nil }

    public func place(at anchor: CGRect, inside viewport: CGRect) {
        let size = (title as NSString).size(withAttributes: [.font: font])
        let width = min(viewport.width - 16, ceil(size.width) + (portrait == nil ? 20 : 44))
        let height = max(ceil(size.height) + 10, portrait == nil ? 0 : 28)
        let x = min(max(anchor.midX - width / 2, viewport.minX + 8), viewport.maxX - width - 8)
        let top = anchor.minY - height - 3
        appearsBelow = top < viewport.minY + 8
        let y = appearsBelow ? min(anchor.maxY + 3, viewport.maxY - height - 8) : top
        frame = CGRect(x: x, y: y, width: width, height: height)
        placementAnchor = CGPoint(x: anchor.midX - x, y: appearsBelow ? 0 : height)
    }

    public override func draw(_ dirtyRect: NSRect) {
        let box = KitCorners.path(bounds, radius: KitMetrics.radius * 1.5)
        fill.setFill()
        box.fill()
        if let portrait {
            let mark = CGRect(x: 9, y: bounds.midY - 9, width: 18, height: 18)
            NSGraphicsContext.saveGraphicsState()
            KitCorners.path(mark, radius: KitMetrics.identityRadius(for: 18)).addClip()
            portrait.draw(in: mark, from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
            NSGraphicsContext.restoreGraphicsState()
        }
        let x: CGFloat = portrait == nil ? 10 : 33
        let text = title as NSString
        let height = text.size(withAttributes: [.font: font]).height
        text.draw(in: CGRect(x: x, y: bounds.midY - height/2, width: bounds.width-x-8, height: ceil(height)),
                  withAttributes: [.font: font, .foregroundColor: ink])
    }
}
