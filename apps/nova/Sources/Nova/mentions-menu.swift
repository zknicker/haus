import AppKit
import HausKit

@MainActor final class ComposerMentionMenu: NSView {
    enum Row {
        case heading(String)
        case option(ComposerMentionIdentity, String?)
        case status(String)
    }

    private let scroll = Scroll()
    private let document = FlippedView()
    private let sticky = Caption()
    private var rows: [(view: NSView, height: CGFloat)] = []
    private var headings: [Caption] = []
    private var palette: Palette?
    private static let shadow: CGFloat = 14
    private var totalHeight: CGFloat { rows.reduce(0) { $0 + $1.height } }
    private var panel: CGRect { bounds.insetBy(dx: Self.shadow, dy: Self.shadow) }
    private var padding: CGFloat { KitMetrics.spacing }
    var buttons: [ComposerMentionOption] { rows.compactMap { $0.view as? ComposerMentionOption } }

    init() {
        super.init(frame: .zero)
        isHidden = true
        setAccessibilityLabel("Mention suggestions")
        scroll.drawsBackground = false
        scroll.borderType = .noBorder
        scroll.hasVerticalScroller = true
        scroll.scrollerStyle = .overlay
        scroll.autohidesScrollers = true
        scroll.documentView = document
        scroll.scrolled = { [weak self] in self?.updateVisibleRows() }
        sticky.isHidden = true
        sticky.setAccessibilityElement(false)
        sticky.wheel = { [weak scroll] event in scroll?.scrollWheel(with: event) }
        addSubview(scroll)
        addSubview(sticky)
    }

    required init?(coder: NSCoder) { nil }
    override var isFlipped: Bool { true }

    func replace(_ entries: [Row], avatars: ComposerMentionAvatars, choose: @escaping (Int) -> Void) {
        for row in rows { row.view.removeFromSuperview() }
        headings = []
        rows = entries.enumerated().map { index, entry in
            switch entry {
            case .heading(let title):
                let caption = Caption()
                caption.text = title
                let height = headings.isEmpty ? 26.5 : 30.25
                headings.append(caption)
                return (caption, height)
            case .status(let text):
                let caption = Caption()
                caption.text = text
                return (caption, 30)
            case let .option(identity, detail):
                let button = ComposerMentionOption(identity: identity, detail: detail, avatars: avatars)
                button.tag = index
                button.choose = { choose(index) }
                return (button, 30)
            }
        }
        for row in rows { document.addSubview(row.view) }
        document.frame.size.height = 0
        scroll.contentView.scroll(to: .zero)
        isHidden = false
    }

    func place(anchor: CGRect, viewport: CGRect, palette: Palette) {
        self.palette = palette
        let gap: CGFloat = 6.4
        let room = max(0, anchor.minY - viewport.minY - gap)
        let height = min(totalHeight + padding * 2 + 2, KitMetrics.spacing * 64, room)
        let width = min(anchor.width, viewport.width)
        let x = min(max(anchor.minX, viewport.minX), viewport.maxX - width)
        let box = CGRect(x: x, y: anchor.minY - gap - height, width: width, height: height)
        let next = box.insetBy(dx: -Self.shadow, dy: -Self.shadow)
        if frame != next || document.frame.height != totalHeight {
            frame = next
            scroll.frame = panel.insetBy(dx: padding + 1, dy: padding + 1)
            document.frame.size = CGSize(width: scroll.contentSize.width, height: totalHeight)
            var y: CGFloat = 0
            for row in rows {
                row.view.frame = CGRect(x: 0, y: y, width: document.bounds.width, height: row.height)
                y += row.height
            }
            scroll.reflectScrolledClipView(scroll.contentView)
        }
        for row in rows {
            (row.view as? Caption)?.ink = palette[.muted]
            (row.view as? ComposerMentionOption)?.palette = palette
        }
        sticky.ink = palette[.muted]
        sticky.fill = palette[.overlay]
        updateVisibleRows()
        needsDisplay = true
    }

    func select(_ index: Int?, reveal: Bool) {
        for button in buttons { button.selected = button.tag == index }
        if reveal, let button = buttons.first(where: { $0.tag == index }) {
            let origin = scroll.contentView.bounds.minY
            let height = scroll.contentSize.height
            let clearance = headings.last(where: { $0.frame.minY < button.frame.minY })?.frame.height ?? 0
            let position = min(button.frame.minY - clearance, max(origin, button.frame.maxY - height))
            scroll.contentView.scroll(to: CGPoint(x: 0, y: max(0, position)))
            scroll.reflectScrolledClipView(scroll.contentView)
        }
    }

    override func hitTest(_ point: NSPoint) -> NSView? {
        guard panel.contains(convert(point, from: superview)) else { return nil }
        return super.hitTest(point)
    }

    override func draw(_ dirtyRect: NSRect) {
        guard let palette else { return }
        let shape = KitCorners.path(panel, radius: KitMetrics.radius * 3)
        NSGraphicsContext.saveGraphicsState()
        let shadow = NSShadow()
        shadow.shadowBlurRadius = 11
        shadow.shadowOffset = CGSize(width: 0, height: -3)
        shadow.shadowColor = NSColor.black.withAlphaComponent(0.16)
        shadow.set()
        palette[.overlay].setFill()
        shape.fill()
        NSGraphicsContext.restoreGraphicsState()
        palette[.outline].setStroke()
        shape.lineWidth = 0.75
        shape.stroke()
    }

    private func updateVisibleRows() {
        guard !isHidden else { return }
        for button in buttons where scroll.documentVisibleRect.intersects(button.frame) {
            button.prepareAvatar()
        }
        let y = scroll.contentView.bounds.minY
        guard let index = headings.lastIndex(where: { $0.frame.minY < y }) else {
            sticky.isHidden = true
            return
        }
        let heading = headings[index]
        let next = headings.indices.contains(index + 1) ? headings[index + 1].frame.minY : .greatestFiniteMagnitude
        let height = heading.frame.height
        let rise = min(0, next - y - height)
        sticky.text = heading.text
        sticky.frame = CGRect(x: scroll.frame.minX, y: scroll.frame.minY, width: scroll.frame.width,
                              height: height + rise)
        sticky.isHidden = sticky.frame.height == 0
    }

    private class FlippedView: NSView {
        override var isFlipped: Bool { true }
    }

    private final class Caption: FlippedView {
        var text = "" { didSet { needsDisplay = true } }
        var ink = NSColor.secondaryLabelColor { didSet { needsDisplay = true } }
        var fill: NSColor?
        var wheel: ((NSEvent) -> Void)?

        override func hitTest(_ point: NSPoint) -> NSView? {
            wheel == nil ? nil : super.hitTest(point)
        }
        override func mouseDown(with event: NSEvent) {}
        override func scrollWheel(with event: NSEvent) { wheel?(event) }

        override func draw(_ dirtyRect: NSRect) {
            fill?.setFill()
            if fill != nil { bounds.fill() }
            drawMentionLabel(text, in: bounds.insetBy(dx: 7.5, dy: 0), font: .systemFont(ofSize: 13), ink: ink)
        }
    }

    private final class Scroll: NSScrollView {
        var scrolled: () -> Void = {}
        override var acceptsFirstResponder: Bool { false }

        override func reflectScrolledClipView(_ clipView: NSClipView) {
            super.reflectScrolledClipView(clipView)
            scrolled()
        }
    }
}

@MainActor final class ComposerMentionOption: NSButton {
    let identity: ComposerMentionIdentity
    var palette: Palette? { didSet { needsDisplay = true } }
    var selected = false {
        didSet {
            guard selected != oldValue else { return }
            setAccessibilitySelected(selected)
            needsDisplay = true
        }
    }
    var choose: () -> Void = {}
    private var hovered = false
    private let detail: String?
    private let avatars: ComposerMentionAvatars

    init(identity: ComposerMentionIdentity, detail: String?, avatars: ComposerMentionAvatars) {
        self.identity = identity
        self.detail = detail
        self.avatars = avatars
        super.init(frame: .zero)
        identifier = .init(identity.id)
        title = identity.name
        isBordered = false
        target = self
        action = #selector(confirm)
        setAccessibilityLabel(identity.name)
        setAccessibilityHelp(detail)
    }

    required init?(coder: NSCoder) { nil }
    override var isFlipped: Bool { true }
    override var acceptsFirstResponder: Bool { false }

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        for area in trackingAreas { removeTrackingArea(area) }
        addTrackingArea(NSTrackingArea(rect: .zero, options: [.mouseEnteredAndExited, .cursorUpdate, .activeInActiveApp, .inVisibleRect],
                                       owner: self, userInfo: nil))
    }

    override func cursorUpdate(with event: NSEvent) { NSCursor.pointingHand.set() }
    override func mouseEntered(with event: NSEvent) { hovered = true; needsDisplay = true }
    override func mouseExited(with event: NSEvent) { hovered = false; needsDisplay = true }
    override func mouseDown(with event: NSEvent) { confirm() }
    @objc private func confirm() { choose() }
    func prepareAvatar() { avatars.prepare(identity, in: self) }

    override func draw(_ dirtyRect: NSRect) {
        guard let palette else { return }
        if hovered || selected {
            palette[.raised].setFill()
            KitCorners.path(bounds, radius: KitMetrics.radius * 3).fill()
        }
        avatars.draw(identity, in: CGRect(x: 9.375, y: 6, width: 18, height: 18), palette: palette, inline: false)
        let x: CGFloat = 31.125
        let font = NSFont.systemFont(ofSize: 13, weight: .medium)
        let maxWidth = max(0, bounds.width - x - 9.375)
        let nameWidth = min(maxWidth, ceil((identity.name as NSString).size(withAttributes: [.font: font]).width))
        drawMentionLabel(identity.name, in: CGRect(x: x, y: 0, width: nameWidth, height: bounds.height),
                         font: font, ink: palette[.text])
        let detailInset = nameWidth + KitMetrics.spacing
        if let detail, maxWidth > detailInset {
            drawMentionLabel(detail, in: CGRect(x: x + detailInset, y: 0, width: maxWidth - detailInset, height: bounds.height),
                             font: .systemFont(ofSize: 13), ink: palette[.muted])
        }
    }
}

@MainActor private func drawMentionLabel(_ label: String, in rect: CGRect, font: NSFont, ink: NSColor) {
    guard rect.width > 0, rect.height > 0 else { return }
    let style = NSMutableParagraphStyle()
    style.lineBreakMode = .byTruncatingTail
    let height = ceil(font.ascender - font.descender + font.leading)
    (label as NSString).draw(in: CGRect(x: rect.minX, y: rect.midY - height / 2, width: rect.width, height: height),
                             withAttributes: [.font: font, .foregroundColor: ink, .paragraphStyle: style])
}
