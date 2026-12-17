import AppKit

@MainActor final class KitAnchoredTooltip: NSView {
    private let font: NSFont
    private let fill: NSColor
    private let ink: NSColor
    private let title: String
    private(set) var placementAnchor: CGPoint = .zero
    private(set) var appearsBelow = false

    init(_ title: String, palette: Palette) {
        self.title = title
        font = palette.fonts[1]
        fill = palette[.tooltip]
        ink = palette[.tooltip_text]
        super.init(frame: .zero)
        setAccessibilityElement(false)
    }

    required init?(coder: NSCoder) { nil }
    override var isFlipped: Bool { true }
    override func hitTest(_ point: NSPoint) -> NSView? { nil }

    func place(at anchor: CGRect, inside viewport: CGRect) {
        let size = (title as NSString).size(withAttributes: [.font: font])
        let width = ceil(size.width) + 20
        let height = ceil(size.height) + 10
        let x = min(max(anchor.midX - width / 2, viewport.minX + 8), viewport.maxX - width - 8)
        let top = anchor.minY - height - 3
        appearsBelow = top < viewport.minY + 8
        let y = appearsBelow ? min(anchor.maxY + 3, viewport.maxY - height - 8) : top
        frame = CGRect(x: x, y: y, width: width, height: height)
        placementAnchor = CGPoint(x: anchor.midX - x, y: appearsBelow ? 0 : height)
    }

    override func draw(_ dirtyRect: NSRect) {
        let box = NSBezierPath(roundedRect: bounds, xRadius: 9, yRadius: 9)
        fill.setFill()
        box.fill()
        (title as NSString).draw(at: CGPoint(x: 10, y: 5), withAttributes: [.font: font, .foregroundColor: ink])
    }
}
