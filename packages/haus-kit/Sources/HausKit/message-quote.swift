import AppKit

/// A quoted message links back to its parent and stays aligned to the reply bubble.
public final class KitMessageQuote: NSButton {
    public override class var cellClass: AnyClass? {
        get { QuoteCell.self }
        set {}
    }

    public static let height: CGFloat = 36
    private let preferredWidth: CGFloat

    public init(text: String, author: String, id: String, target: AnyObject, action: Selector) {
        let line = text.split(whereSeparator: \.isWhitespace).joined(separator: " ")
        let title = line.isEmpty ? "Attachment" : line
        preferredWidth = max(64, CGFloat(KitMetrics.labelWidth(title)) + 32)
        super.init(frame: .zero)
        self.title = title
        self.target = target
        self.action = action
        identifier = .init("quote/" + id)
        setAccessibilityLabel("Jump to \(author)’s message, \(title)")
        isBordered = false
        font = .systemFont(ofSize: 13)
        lineBreakMode = .byTruncatingTail
        wantsLayer = true
        layer?.cornerRadius = KitMetrics.bubbleRadius
        layer?.borderWidth = 1
        toolTip = title
    }

    public required init?(coder: NSCoder) { nil }

    public func apply(_ palette: Palette) {
        contentTintColor = palette[.muted]
        layer?.borderColor = palette[.line].cgColor
    }

    public func place(above box: CGRect, trailing: Bool, width: CGFloat) {
        let w = min(width * 0.525, preferredWidth)
        frame = CGRect(x: trailing ? box.maxX - w : box.minX, y: box.minY - Self.height, width: w, height: Self.height)
    }
}

private final class QuoteCell: NSButtonCell {
    override func drawTitle(_ title: NSAttributedString, withFrame frame: NSRect, in view: NSView) -> NSRect {
        super.drawTitle(title, withFrame: frame.intersection(view.bounds.insetBy(dx: 12, dy: 0)), in: view)
    }
}
