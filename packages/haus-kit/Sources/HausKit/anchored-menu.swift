import AppKit

/// A menu surface inside the window. The host supplies its current options and routes input
/// through the same row rectangles for pointer, keyboard, and accessibility.
@MainActor public final class KitAnchoredMenu: NSView {
    public enum Row {
        case item(label: String, selected: Bool, enabled: Bool, icon: String? = nil)
        case suggestion(label: String, detail: String?, icon: String)
        case header(String)
        case separator
    }

    public private(set) var rows: [Row]
    private let header: NSView?
    private let footer: NSView?
    public let isSelection: Bool
    private var colors: Palette?
    private var rowHeights: [CGFloat] = []
    private var rowStarts: [CGFloat] = []
    private var contentHeight: CGFloat = 0
    private var scrollOffset: CGFloat = 0
    private var gutter: CGFloat { isSelection && header == nil ? 3 : 4.5 }
    private var rowGap: CGFloat { header == nil ? (isSelection ? 3 : 1.5) : 0 }
    private var topInset: CGFloat { gutter + (header?.frame.height ?? (isSelection ? rowGap : 0)) }
    private var bottomInset: CGFloat { gutter + (footer?.frame.height ?? 0) }
    private let shadowInset: CGFloat = 12
    public var focused: Int? { didSet { needsDisplay = true } }
    public var showsFocus = false { didSet { needsDisplay = true } }
    public var hovered: Int? { didSet { needsDisplay = true } }
    public var pressed: Int? { didSet { needsDisplay = true } }

    public private(set) var placementAnchor: CGPoint = .zero
    public private(set) var appearsBelow = true

    public var panel: CGRect { bounds.insetBy(dx: shadowInset, dy: shadowInset) }
    public var visibleRows: Range<Int> {
        let first = rowStarts.indices.first { rowStarts[$0] + rowHeights[$0] > scrollOffset } ?? rowStarts.count
        let end = rowStarts.firstIndex { $0 >= scrollOffset + contentBounds.height } ?? rowStarts.count
        return first..<max(first, end)
    }
    private var contentBounds: CGRect {
        CGRect(x: panel.minX + gutter, y: panel.minY + topInset, width: panel.width - 2 * gutter,
               height: max(0, panel.height - topInset - bottomInset))
    }
    private var maximumScroll: CGFloat { max(0, contentHeight - contentBounds.height) }

    public init(rows: [Row], isSelection: Bool, header: NSView? = nil, footer: NSView? = nil) {
        self.rows = rows
        self.isSelection = isSelection
        self.header = header
        self.footer = footer
        super.init(frame: .zero)
        setAccessibilityElement(false)
        if let header { addSubview(header) }
        if let footer { addSubview(footer) }
    }

    public func replaceRows(_ rows: [Row]) {
        self.rows = rows
        focused = nil
        hovered = nil
        pressed = nil
        scrollOffset = 0
        rowStarts = []
        rowHeights = []
    }

    public required init?(coder: NSCoder) { nil }
    public override var isFlipped: Bool { true }
    public var isClosing = false
    public override func hitTest(_ point: NSPoint) -> NSView? {
        guard !isClosing, let hit = super.hitTest(point), hit !== self else { return nil }
        return hit
    }

    public func place(
        anchor: CGRect, viewport: CGRect, palette: Palette,
        width minimum: CGFloat, trailing: Bool, preferAbove: Bool = false, listHeight: CGFloat? = nil
    ) {
        colors = palette
        let font = palette.fonts[7]
        let heading = headerFont(palette)
        let rowHeight = ceil(max(isSelection && header == nil ? 29 : 26, font.ascender - font.descender + 10))
        rowStarts.removeAll(keepingCapacity: true)
        rowHeights.removeAll(keepingCapacity: true)
        var nextStart: CGFloat = 0
        var longest: CGFloat = 0
        for row in rows {
            rowStarts.append(nextStart)
            let height: CGFloat
            switch row {
            case let .item(label, _, _, icon):
                height = footer == nil ? rowHeight : max(rowHeight, 27)
                longest = max(longest, labelWidth(label, font: font) + (icon == nil ? 0 : 18))
            case let .suggestion(label, detail, _):
                let secondary = detail.map { labelWidth($0, font: palette.fonts[1]) } ?? 0
                longest = max(longest, max(labelWidth(label, font: font), secondary) + 20)
                height = detail == nil ? rowHeight : rowHeight + ceil(palette.fonts[1].ascender - palette.fonts[1].descender)
            case let .header(label):
                height = max(footer == nil ? 0 : 22.5, ceil(heading.ascender - heading.descender + 7.5))
                longest = max(longest, labelWidth(label, font: heading))
            case .separator:
                height = 6
            }
            rowHeights.append(height)
            nextStart += height + rowGap
        }
        contentHeight = max(0, nextStart - rowGap)
        let viewport = viewport.insetBy(dx: 12, dy: 12)
        let width = min(viewport.width, max(minimum, ceil(longest) + (isSelection ? 43 : 29)))
        let gap: CGFloat = 8
        let below = viewport.maxY - anchor.maxY - gap
        let above = anchor.minY - viewport.minY - gap
        let fullHeight = topInset + bottomInset + (listHeight ?? contentHeight)
        appearsBelow = preferAbove ? (fullHeight > above && below > above) : (fullHeight <= below || below >= above)
        let space = appearsBelow ? below : above
        let height = min(fullHeight, max(rowHeight + topInset + bottomInset, space))
        let x = min(max(trailing ? anchor.maxX - width : anchor.minX, viewport.minX), viewport.maxX - width)
        let y = appearsBelow ? anchor.maxY + gap : anchor.minY - gap - height
        frame = CGRect(x: x - shadowInset, y: y - shadowInset, width: width + 2 * shadowInset, height: height + 2 * shadowInset)
        header?.frame = .init(x: contentBounds.minX, y: panel.minY + gutter,
                              width: contentBounds.width, height: topInset - gutter)
        footer?.frame = .init(x: contentBounds.minX, y: contentBounds.maxY,
                              width: contentBounds.width, height: bottomInset - gutter)
        scrollOffset = min(scrollOffset, maximumScroll)
        if let focused { reveal(focused) }
        placementAnchor = CGPoint(
            x: min(panel.maxX, max(panel.minX, anchor.midX - frame.minX)),
            y: appearsBelow ? panel.minY : panel.maxY)
        needsDisplay = true
    }

    public func rowBounds(_ index: Int) -> CGRect {
        let content = contentBounds
        return CGRect(
            x: content.minX, y: content.minY + rowStarts[index] - scrollOffset,
            width: content.width, height: rowHeights[index])
    }

    public func visibleRowBounds(_ index: Int) -> CGRect { rowBounds(index).intersection(contentBounds) }

    public func index(at point: CGPoint) -> Int? {
        visibleRows.first { index in
            switch rows[index] {
            case .item(_, _, true, _), .suggestion: return visibleRowBounds(index).contains(point)
            default: return false
            }
        }
    }

    public func reveal(_ index: Int) {
        let start = rowStarts[index]
        let end = start + rowHeights[index]
        scrollOffset = min(maximumScroll, min(start, max(scrollOffset, end - contentBounds.height)))
        needsDisplay = true
    }

    public func scroll(rows step: Int) {
        guard !rowStarts.isEmpty else { return }
        let row = rowStarts.lastIndex { $0 <= scrollOffset } ?? 0
        let target = min(rowStarts.count - 1, max(0, row + step))
        scrollOffset = min(maximumScroll, rowStarts[target])
        needsDisplay = true
    }

    public override func draw(_ dirtyRect: NSRect) {
        guard let colors else { return }
        let radius = KitMetrics.radius * 2 + (footer == nil ? 4.5 : 0)
        let surface = KitCorners.path(panel, radius: radius)
        NSGraphicsContext.saveGraphicsState()
        let depth = NSShadow()
        depth.shadowBlurRadius = 10
        depth.shadowOffset = CGSize(width: 0, height: -3)
        depth.shadowColor = .black.withAlphaComponent(0.24)
        depth.set()
        colors[.overlay].setFill()
        surface.fill()
        NSGraphicsContext.restoreGraphicsState()
        colors[.outline].setStroke()
        surface.lineWidth = 0.5
        surface.stroke()

        NSGraphicsContext.saveGraphicsState()
        NSBezierPath(rect: contentBounds).addClip()
        for index in visibleRows { drawRow(index, colors: colors) }
        NSGraphicsContext.restoreGraphicsState()
    }

    private func drawRow(_ index: Int, colors: Palette) {
        let rect = rowBounds(index)
        switch rows[index] {
        case .separator:
            let inset = panel.width * 0.03
            colors[.outline].setFill()
            NSBezierPath(rect: CGRect(x: panel.minX + inset, y: rect.midY - 0.25, width: panel.width - 2 * inset, height: 0.5)).fill()
        case let .header(label):
            drawLabel(label, in: rect.insetBy(dx: 8, dy: 0), font: headerFont(colors), ink: colors[.muted])
        case let .suggestion(label, detail, icon):
            if index == focused || index == pressed {
                colors[index == pressed ? .segment : .raised].setFill()
                KitCorners.path(rect.insetBy(dx: 1, dy: 1), radius: KitMetrics.radius * 2).fill()
            }
            if let mark = NSImage(systemSymbolName: icon, accessibilityDescription: nil)?
                .withSymbolConfiguration(.init(pointSize: 14, weight: .regular))?
                .withSymbolConfiguration(.init(paletteColors: [colors[.muted]]))
            {
                mark.draw(in: CGRect(x: rect.minX + 11, y: rect.midY - 7, width: 14, height: 14),
                          from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
            }
            var text = CGRect(x: rect.minX + 36, y: rect.minY, width: rect.width - 47, height: rect.height)
            if let detail {
                text.size.height /= 2
                drawLabel(label, in: text.offsetBy(dx: 0, dy: 2), font: colors.fonts[7], ink: colors[.text])
                drawLabel(detail, in: text.offsetBy(dx: 0, dy: text.height - 2), font: colors.fonts[1], ink: colors[.muted])
            } else {
                drawLabel(label, in: text, font: colors.fonts[7], ink: colors[.text])
            }
        case let .item(label, selected, enabled, icon):
            let radius = KitMetrics.radius * 2 - (footer == nil ? 0 : KitMetrics.spacing * 1.5)
            let shape = KitCorners.path(rect.insetBy(dx: 1, dy: 1), radius: radius)
            if enabled && index == hovered {
                colors[index == pressed ? .segment : .raised].setFill()
                shape.fill()
            }
            if enabled && showsFocus && index == focused {
                colors[.focus].setStroke()
                shape.lineWidth = 2
                shape.stroke()
            }
            let labelInset: CGFloat = icon == nil ? (isSelection ? 10 : 8) : 27
            let labelWidth = rect.width - labelInset - (isSelection || selected ? 26 : 8)
            let labelRect = CGRect(x: rect.minX + labelInset, y: rect.minY, width: labelWidth, height: rect.height)
            let ink = colors[enabled ? .text : .muted]
            if let icon, let symbol = NSImage(systemSymbolName: icon, accessibilityDescription: nil)?
                .withSymbolConfiguration(.init(pointSize: 10, weight: .regular))?
                .withSymbolConfiguration(.init(paletteColors: [ink]))
            {
                symbol.draw(in: .init(x: rect.minX + 7, y: rect.midY - 5, width: 10, height: 10),
                            from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
            }
            drawLabel(label, in: labelRect, font: colors.fonts[7], ink: ink)
            if selected, let check = NSImage(systemSymbolName: "checkmark", accessibilityDescription: nil)?
                .withSymbolConfiguration(.init(pointSize: 7.5, weight: .semibold))?
                .withSymbolConfiguration(.init(paletteColors: [ink]))
            {
                let size = icon == nil ? check.size : NSSize(width: 8, height: 6)
                check.draw(
                    in: CGRect(x: rect.maxX - 12 - size.width / 2, y: rect.midY - size.height / 2,
                               width: size.width, height: size.height),
                    from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
            }
        }
    }

    private func headerFont(_ colors: Palette) -> NSFont { colors.fonts[1] }

    private func labelWidth(_ label: String, font: NSFont) -> CGFloat {
        (label as NSString).size(withAttributes: [.font: font]).width
    }

    private func drawLabel(_ label: String, in rect: CGRect, font: NSFont, ink: NSColor) {
        let paragraph = NSMutableParagraphStyle()
        paragraph.lineBreakMode = .byTruncatingTail
        let attributes: [NSAttributedString.Key: Any] = [
            .font: font, .foregroundColor: ink, .paragraphStyle: paragraph,
        ]
        let height = ceil(font.ascender - font.descender + font.leading)
        (label as NSString).draw(
            in: CGRect(x: rect.minX, y: rect.midY - height / 2, width: rect.width, height: height),
            withAttributes: attributes)
    }
}
