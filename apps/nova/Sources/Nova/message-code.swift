import AppKit
import HausKit

struct MessageCode {
    static let minimumWidth: CGFloat = 116
    private static let gap = KitMetrics.spacing * 2.5
    let box: CGRect
    let text: String
    let numbers: [CGPoint]

    // Reserve a hanging gutter without inserting line numbers into selectable text.
    static func reserveGutters(in body: NSMutableAttributedString) -> Bool {
        var found = false
        body.enumerateAttribute(.fencedCode, in: NSRange(location: 0, length: body.length)) { raw, range, _ in
            guard let source = raw as? String,
                let font = body.attribute(.font, at: range.location, effectiveRange: nil) as? NSFont,
                let style = body.attribute(.paragraphStyle, at: range.location, effectiveRange: nil)
                    as? NSParagraphStyle else { return }
            let count = source.utf8.count(where: { $0 == 10 }) + 1
            let width = (String(count) as NSString).size(withAttributes: [.font: font]).width + gap
            let numbered = NSMutableParagraphStyle()
            numbered.setParagraphStyle(style)
            numbered.firstLineHeadIndent += width
            numbered.headIndent += width
            body.addAttribute(.paragraphStyle, value: numbered, range: range)
            found = true
        }
        return found
    }

    @MainActor func draw(_ palette: Palette) {
        palette[.raised].setFill()
        KitCorners.path(box, radius: KitMetrics.radius * 1.5).fill()
        let font = NSFont.monospacedSystemFont(ofSize: KitMetrics.bodySize, weight: .regular)
        let style: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: palette[.muted].withAlphaComponent(0.7)]
        for (index, point) in numbers.enumerated() {
            let label = String(index + 1) as NSString
            let size = label.size(withAttributes: style)
            label.draw(at: CGPoint(x: point.x - Self.gap - size.width, y: point.y - size.height/2), withAttributes: style)
        }
    }
}

extension Transcript {
    func codePanels(in range: NSRange, bubble: inout CGRect) -> [MessageCode] {
        guard let text = view.textStorage, let layout = view.layoutManager, let container = view.textContainer else { return [] }
        var blocks: [(CGRect, String, [CGPoint])] = []
        let source = text.string as NSString
        text.enumerateAttribute(.fencedCode, in: range) { value, code, _ in
            guard let codeText = value as? String, code.location > 0 else { return }
            let header = source.paragraphRange(for: NSRange(location: code.location - 1, length: 0))
            let chars = NSUnionRange(header, code)
            let glyphs = layout.glyphRange(forCharacterRange: chars, actualCharacterRange: nil)
            let bounds = layout.boundingRect(forGlyphRange: glyphs, in: container)
            let origin = view.textContainerOrigin
            var numbers: [CGPoint] = []
            var cursor = code.location
            while cursor < NSMaxRange(code) {
                let glyph = layout.glyphIndexForCharacter(at: cursor)
                let line = layout.lineFragmentUsedRect(forGlyphAt: glyph, effectiveRange: nil)
                numbers.append(CGPoint(x: line.minX + origin.x, y: line.midY + origin.y))
                cursor = NSMaxRange(source.lineRange(for: .init(location: cursor, length: 0)))
            }
            blocks.append((bounds.offsetBy(dx: origin.x, dy: origin.y), codeText, numbers))
        }
        guard !blocks.isEmpty else { return [] }
        bubble.size.width = max(bubble.width, MessageCode.minimumWidth + 2 * KitMetrics.bubbleX)
        return blocks.map { rect, text, numbers in
            let box = CGRect(x: bubble.minX + KitMetrics.bubbleX, y: rect.minY,
                             width: bubble.width - 2 * KitMetrics.bubbleX, height: rect.height)
            return MessageCode(box: box, text: text, numbers: numbers)
        }
    }

    func decorateCode(in surface: Surface) {
        let color = Palette(surface.scene)[.text]
        for row in rows {
            for (index, block) in row.code.enumerated() {
                let button = CopyCodeButton(block.text, clipboard: { [weak view] in view?.clipboard() })
                button.identifier = .init("code/\(row.message.id ?? row.message.nonce)/\(index)")
                button.contentTintColor = color
                button.frame = CGRect(x: block.box.maxX - 23, y: block.box.minY + 1, width: 22, height: 20)
                install(button)
            }
        }
    }
}

private final class CopyCodeButton: NSButton {
    private let code: String
    private let clipboard: () -> NSPasteboard?

    init(_ code: String, clipboard: @escaping () -> NSPasteboard?) {
        self.code = code
        self.clipboard = clipboard
        super.init(frame: .zero)
        image = NSImage(systemSymbolName: "document.on.document", accessibilityDescription: nil)
        isBordered = false
        target = self
        action = #selector(copyCode)
        toolTip = "Copy code"
        setAccessibilityLabel("Copy code")
    }

    required init?(coder: NSCoder) { fatalError("No storyboard") }

    @objc private func copyCode() {
        guard let clipboard = clipboard() else { return }
        clipboard.clearContents()
        if clipboard.setString(code, forType: .string) {
            image = NSImage(systemSymbolName: "checkmark", accessibilityDescription: nil)
            setAccessibilityLabel("Copied code")
        }
    }
}
