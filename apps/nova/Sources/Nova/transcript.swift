import AppKit
import HausKit
import HausModels

@MainActor final class Transcript: NSObject, NSTextViewDelegate {
    var openLink: (URL) -> Void = { _ in }
    private let links = try! NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue)

    let scroll = NSTextView.scrollableTextView()
    var view: NSTextView { scroll.documentView as! NSTextView }
    private var displayed: [ChatMessage] = []
    private(set) var ranges: [(NSRange, ChatMessage)] = []

    override init() {
        super.init()
        view.delegate = self
        scroll.drawsBackground = false
        scroll.borderType = .noBorder
        view.isEditable = false
        view.linkTextAttributes = [.cursor: NSCursor.pointingHand]
        view.drawsBackground = false
        view.textContainerInset = CGSize(width: 0, height: 18)
        view.textContainer?.lineFragmentPadding = 15
        view.textContainer?.replaceLayoutManager(BubbleLayout())
        view.setAccessibilityLabel("Messages")
    }

    func textView(_ textView: NSTextView, clickedOnLink link: Any, at charIndex: Int) -> Bool {
        if let url = link as? URL, url.isWebLink { openLink(url) }
        return true
    }

    func visibleSequence(in id: String) -> Int {
        guard !view.isHiddenOrHasHiddenAncestor, let layout = view.layoutManager,
            let container = view.textContainer
        else { return 0 }
        let origin = view.textContainerOrigin
        let rect = view.visibleRect.offsetBy(dx: -origin.x, dy: -origin.y)
        let glyphs = layout.glyphRange(forBoundingRect: rect, in: container)
        let visible = layout.characterRange(forGlyphRange: glyphs, actualGlyphRange: nil)
        return ranges.last { range, message in
            message.chatID == id && NSIntersectionRange(range, visible).length > 0
        }?.1.sequence ?? 0
    }

    func show(_ messages: [ChatMessage], viewer: String?) {
        guard displayed != messages else { return }
        let follow =
            displayed.last?.chatID != messages.last?.chatID
            || view.visibleRect.maxY >= view.bounds.maxY - view.textContainerInset.height
        displayed = messages
        ranges.removeAll(keepingCapacity: true)
        let text = NSMutableAttributedString()
        for message in messages {
            let name: String
            let mine: Bool
            switch message.author {
            case .agent(let id, let profile):
                name = profile?.displayName ?? id
                mine = false
            case .human(let profile, let id):
                name = profile?.displayName ?? id
                mine = id == viewer
            case .system:
                name = "Haus"
                mine = false
            }
            let date = message.createdAt.formatted(
                date: Calendar.current.isDateInToday(message.createdAt) ? .omitted : .abbreviated,
                time: .shortened)
            let header = NSMutableParagraphStyle()
            header.alignment = mine ? .right : .left
            header.paragraphSpacingBefore = text.length == 0 ? 0 : 20
            header.paragraphSpacing = 10
            if !mine {
                text.append(
                    NSAttributedString(
                        string: name + "   ",
                        attributes: [
                            .font: NSFont.systemFont(ofSize: 13, weight: .semibold),
                            .foregroundColor: NSColor.labelColor, .paragraphStyle: header,
                        ]))
            }
            text.append(
                NSAttributedString(
                    string: date + "\n",
                    attributes: [
                        .font: NSFont.systemFont(ofSize: 12), .foregroundColor: NSColor.secondaryLabelColor,
                        .paragraphStyle: header,
                    ]))
            let body =
                message.content.isEmpty
                ? message.attachments.map(\.filename).joined(separator: ", ") : message.content
            let paragraph = NSMutableParagraphStyle()
            paragraph.alignment = header.alignment
            paragraph.lineSpacing = 2
            let range = NSRange(location: text.length, length: body.utf16.count)
            text.append(
                NSAttributedString(
                    string: body + "\n",
                    attributes: [
                        .font: NSFont.systemFont(ofSize: KitMetrics.bodySize), .paragraphStyle: paragraph,
                        .foregroundColor: mine ? NSColor.white : NSColor.textColor,
                    ]))
            text.addAttribute(
                .backgroundColor, value: mine ? NSColor.systemBlue : NSColor.quaternaryLabelColor,
                range: range)
            if body.contains("://") {
                for match in links.matches(in: body, range: NSRange(location: 0, length: range.length)) {
                    let raw = (body as NSString).substring(with: match.range).lowercased()
                    guard raw.hasPrefix("https://") || raw.hasPrefix("http://"),
                        let url = match.url, url.isWebLink
                    else { continue }
                    let link = NSRange(
                        location: range.location + match.range.location, length: match.range.length)
                    text.addAttribute(.link, value: url, range: link)
                    text.addAttribute(
                        .foregroundColor, value: mine ? NSColor.white : NSColor.linkColor, range: link)
                    text.addAttribute(.underlineStyle, value: NSUnderlineStyle.single.rawValue, range: link)
                }
            }
            ranges.append((range, message))
        }
        view.textStorage?.setAttributedString(text)
        if follow { view.scrollToEndOfDocument(nil) }
    }
}

/// Keep selection, copying and wrapping in TextKit. Only the message background is custom.
private final class BubbleLayout: NSLayoutManager {
    override func fillBackgroundRectArray(
        _ rects: UnsafePointer<NSRect>, count: Int, forCharacterRange range: NSRange, color: NSColor
    ) {
        guard color == .systemBlue || color == .quaternaryLabelColor else {
            super.fillBackgroundRectArray(rects, count: count, forCharacterRange: range, color: color)
            return
        }
        let box = UnsafeBufferPointer(start: rects, count: count).reduce(CGRect.null) { $0.union($1) }
        NSBezierPath(
            roundedRect: box.insetBy(dx: -KitMetrics.bubbleX, dy: -KitMetrics.bubbleY),
            xRadius: KitMetrics.bubbleRadius, yRadius: KitMetrics.bubbleRadius
        ).fill()
    }
}
