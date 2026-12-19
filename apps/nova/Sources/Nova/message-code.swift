import AppKit
import HausKit

/// One fenced code panel. The header label and the code stay TextKit text, so
/// selection and Copy read exactly what is shown; numbers are drawn, never selected.
struct MessageCode {
    static let minimumWidth: CGFloat = 116
    private static let gap = KitMetrics.spacing * 2.5
    let box: CGRect
    let text: String
    let font: NSFont
    let numbers: [CGPoint]

    /// Electron numbers only code with more than one line.
    static func numbered(_ code: String) -> Bool { code.utf8.contains(10) }

    /// Reserve a gutter without inserting line numbers into selectable text.
    static func reserveGutters(in body: NSMutableAttributedString) -> Bool {
        var found = false
        body.enumerateAttribute(.fencedCode, in: NSRange(location: 0, length: body.length)) { raw, range, _ in
            guard let source = raw as? String else { return }
            found = true
            if numbered(source),
                let font = body.attribute(.font, at: range.location, effectiveRange: nil) as? NSFont,
                let style = body.attribute(.paragraphStyle, at: range.location, effectiveRange: nil) as? NSParagraphStyle {
                let count = source.utf8.count(where: { $0 == 10 }) + 1
                let width = (String(count) as NSString).size(withAttributes: [.font: font]).width + gap
                let gutter = NSMutableParagraphStyle()
                gutter.setParagraphStyle(style)
                gutter.firstLineHeadIndent += width
                gutter.headIndent += width
                body.addAttribute(.paragraphStyle, value: gutter, range: range)
            }
        }
        return found
    }

    @MainActor func draw(_ palette: Palette) {
        palette[.raised].setFill()
        KitCorners.path(box, radius: KitMetrics.radius * 1.5).fill()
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
        var blocks: [(CGRect, String, NSFont, [CGPoint])] = []
        let source = text.string as NSString
        let origin = view.textContainerOrigin
        text.enumerateAttribute(.fencedCode, in: range) { value, code, _ in
            guard let codeText = value as? String, code.location > 0 else { return }
            let header = source.paragraphRange(for: NSRange(location: code.location - 1, length: 0))
            let glyphs = layout.glyphRange(forCharacterRange: NSUnionRange(header, code), actualCharacterRange: nil)
            let bounds = layout.boundingRect(forGlyphRange: glyphs, in: container)
            let font = text.attribute(.font, at: code.location, effectiveRange: nil) as? NSFont
                ?? .monospacedSystemFont(ofSize: KitMetrics.bodySize, weight: .regular)
            var numbers: [CGPoint] = []
            var cursor = code.location
            // Number each source line at its first fragment, so wrapped lines keep one number.
            let limit = MessageCode.numbered(codeText) ? NSMaxRange(code) : cursor
            while cursor < limit {
                let glyph = layout.glyphIndexForCharacter(at: cursor)
                let line = layout.lineFragmentUsedRect(forGlyphAt: glyph, effectiveRange: nil)
                numbers.append(CGPoint(x: line.minX + origin.x, y: line.midY + origin.y))
                cursor = NSMaxRange(source.lineRange(for: .init(location: cursor, length: 0)))
            }
            blocks.append((bounds.offsetBy(dx: origin.x, dy: origin.y), codeText, font, numbers))
        }
        guard !blocks.isEmpty else { return [] }
        bubble.size.width = max(bubble.width, MessageCode.minimumWidth + 2 * KitMetrics.bubbleX)
        return blocks.map { rect, text, font, numbers in
            let box = CGRect(x: bubble.minX + KitMetrics.bubbleX, y: rect.minY,
                             width: bubble.width - 2 * KitMetrics.bubbleX, height: rect.height)
            return MessageCode(box: box, text: text, font: font, numbers: numbers)
        }
    }

    /// A rebuild makes new buttons, so focus restoration still finds a fresh control,
    /// but each keeps its block's feedback face so a new message never drops Copied.
    func codeButtons(for row: MessageRow, previous: [CopyCodeButton], palette: Palette) -> [CopyCodeButton] {
        return row.code.enumerated().map { index, block in
            let key = NSUserInterfaceItemIdentifier("code/\(row.message.id ?? row.message.nonce)/\(index)")
            let face = previous.indices.contains(index) && previous[index].code == block.text ? previous[index].face : nil
            let button = CopyCodeButton(block.text, face: face ?? KitCopyButton(frame: .zero),
                                        clipboard: { [weak view] in view?.clipboard() })
            button.identifier = key
            button.connect(surface, palette: palette)
            return button
        }
    }

    /// Surface calls this each frame, and with 1 when motion is not allowed.
    func advanceCodeCopies(by seconds: CGFloat) {
        for button in codeCopies { button.face.advance(by: seconds) }
    }

    var codeCopyAnimating: Bool { codeCopies.contains { $0.face.animating } }
}
