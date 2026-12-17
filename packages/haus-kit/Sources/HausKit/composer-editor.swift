import AppKit

extension KitEditor {
    /// Compact width stays fixed while the editor moves out from between the actions.
    /// Probe the draft offscreen so measuring never changes selection, IME state or scroll.
    public func composerHeight(width: CGFloat, maxHeight: CGFloat, scale: CGFloat = 1) -> Float {
        let line = 21 * scale
        let compact = width - 1 - 24 * KitMetrics.spacing
        guard let storage = textStorage, storage.length > 0, compact > 0 else { return 0 }
        let hardBreak = string.rangeOfCharacter(from: .newlines) != nil
        if !hardBreak && storage.size().width <= compact { return 0 }
        let expanded = width - 1 - 6 * KitMetrics.spacing
        let text = NSMutableAttributedString(attributedString: storage)
        // A trailing newline has an empty last fragment. Measure it before the caret paints.
        if string.last?.isNewline == true {
            text.append(NSAttributedString(string: "\u{200B}", attributes: typingAttributes))
        }
        let size = NSSize(width: expanded, height: maxHeight + line)
        let h = text.boundingRect(with: size, options: [.usesLineFragmentOrigin, .usesFontLeading]).height
        return Float(min(maxHeight, max(line, h.rounded())))
    }

    public func setMessageStyle(scale: CGFloat = 1) {
        let height = 21 * scale
        guard defaultParagraphStyle?.minimumLineHeight != height else { return }
        let style = NSMutableParagraphStyle()
        style.minimumLineHeight = height
        style.maximumLineHeight = height
        defaultParagraphStyle = style
        typingAttributes[.paragraphStyle] = style
        if let storage = textStorage {
            storage.addAttribute(.paragraphStyle, value: style, range: NSRange(location: 0, length: storage.length))
        }
    }

    public func positionMessage(in scroll: NSScrollView, at rect: CGRect, fitting textHeight: CGFloat) {
        guard !rect.isEmpty else { return }
        if scroll.frame != rect { scroll.frame = rect }
        minSize = rect.size
        if frame.width != rect.width {
            setFrameSize(.init(width: rect.width, height: max(frame.height, rect.height)))
        }
        sizeToFit()
        let fitted = CGSize(width: rect.width, height: max(frame.height, rect.height))
        if frame.size != fitted { setFrameSize(fitted) }
        if frame.origin != .zero { setFrameOrigin(.zero) }
        // TextKit follows a newly inserted line before the shell has room for it.
        // Keep the first line stationary until genuinely overflowing content needs to scroll.
        if frame.height <= max(rect.height, textHeight) + 1 && scroll.contentView.bounds.origin != .zero {
            scroll.contentView.scroll(to: .zero)
        }
    }
}
