import AppKit
import HausKit
import HausModels
import UniformTypeIdentifiers

extension ChatAuthor {
    var profileName: String? {
        switch self {
        case .agent(_, let profile), .human(let profile, _): profile?.displayName
        case .system: "Haus"
        }
    }
    var name: String { profileName ?? id ?? "Haus" }

    var avatar: String? {
        switch self {
        case .agent(_, let profile), .human(let profile, _): profile?.avatarURL
        case .system: nil
        }
    }

    var id: String? {
        switch self {
        case .agent(let id, _), .human(_, let id): id
        case .system: nil
        }
    }

    var person: Bool {
        if case .human = self { return true }
        return false
    }
}

struct MessageRow {
    let message: TranscriptEntry
    let range: NSRange
    let mine: Bool
    let follows: Bool
    let continues: Bool
    var box: CGRect = .zero
    var code: [MessageCode] = []
    var end: Bool { message.author.person }
    var quoted: Bool { !follows && message.quote != nil }
    var body: Bool { !message.content.isEmpty || message.attachments.isEmpty }
    var mediaHeight: CGFloat { message.attachments.isEmpty ? 0 : KitMetrics.mediaHeight + 10 }
    var extra: CGFloat { mediaHeight + (message.posted?.reactions.isEmpty == false ? 34 : 0) }
    var fullBounds: CGRect { box.insetBy(dx: 0, dy: 0).union(CGRect(x: box.minX, y: box.maxY, width: box.width, height: extra)) }
}

extension AttachmentMetadata {
    var image: Bool {
        if mediaType.hasPrefix("image/") { return true }
        guard mediaType == "application/octet-stream" || mediaType.isEmpty else { return false }
        return UTType(filenameExtension: (filename as NSString).pathExtension)?.conforms(to: .image) == true
    }
}

@MainActor struct MessageBody {
    let palette: Palette
    let width: CGFloat
    let viewer: String?
    let projectLinks: TranscriptProjectLinks

    func layout(_ messages: [TranscriptEntry]) -> (NSAttributedString, [MessageRow]) {
        let text = NSMutableAttributedString()
        var rows: [MessageRow] = []
        for (i, message) in messages.enumerated() {
            let mine = message.author.person && message.author.id == viewer
            let follows = message.follows(rows.last?.message)
            let continues = i + 1 < messages.count && messages[i+1].follows(message)
            let end = message.author.person
            let extra = rows.last?.extra ?? 0
            let quote = follows ? nil : message.quote
            let gap: CGFloat = i == 0 ? 0 : extra + (follows ? 4 : 24) + 2 * KitMetrics.bubbleY
            let header = !follows && (!mine || quote != nil)
            if header {
                let name = mine ? "You" : message.author.name
                let paragraph = NSMutableParagraphStyle()
                paragraph.paragraphSpacingBefore = max(0, gap - KitMetrics.bubbleY)
                paragraph.paragraphSpacing = 12 + (quote == nil ? 0 : 36)
                paragraph.alignment = end ? .right : .left
                paragraph.firstLineHeadIndent = KitMetrics.bubbleX + 42
                paragraph.tailIndent = -KitMetrics.bubbleX
                paragraph.lineBreakMode = .byTruncatingTail
                let line = name + (quote.map { " replied to " + $0.author.name } ?? "") + "\n"
                text.append(NSAttributedString(string: line, attributes: [
                    .font: NSFont.systemFont(ofSize: 13, weight: .medium),
                    .foregroundColor: palette[end || quote != nil ? .muted : .accent_text],
                    .paragraphStyle: paragraph,
                ]))
            }
            let body = styled(message, mine: mine, before: header ? 0 : gap)
            let range = NSRange(location: text.length, length: body.length - 1)
            text.append(body)
            rows.append(MessageRow(message: message, range: range, mine: mine, follows: follows, continues: continues))
        }
        let footer = NSMutableParagraphStyle()
        footer.paragraphSpacingBefore = (rows.last?.extra ?? 0) + 52
        text.append(NSAttributedString(string: "\u{200b}", attributes: [.paragraphStyle: footer, .font: NSFont.systemFont(ofSize: 1)]))
        return (text, rows)
    }

    private func styled(_ message: TranscriptEntry, mine: Bool, before: CGFloat) -> NSAttributedString {
        let source = message.content.isEmpty ? "\u{200b}" : message.content
        let foreground = palette[mine ? .on_accent : .text]
        let rendered = richMarkdown(source, palette: palette, foreground: foreground) { url in
            projectLinks.projectID(for: url, in: message.posted) != nil
        }
        let body = NSMutableAttributedString(attributedString: rendered)
        if body.length == 0 { body.append(NSAttributedString(string: source)) }
        let end = message.author.person
        let pad = KitMetrics.bubbleX
        let maxWidth = min(588, floor(width * 0.75)) - 2 * pad
        var indent: CGFloat = 0
        let hasCode = MessageCode.reserveGutters(in: body)
        body.enumerateAttribute(.paragraphStyle, in: NSRange(location: 0, length: body.length)) { style, _, _ in
            indent = max(indent, (style as? NSParagraphStyle)?.headIndent ?? 0)
        }
        let measure = min(maxWidth, max(hasCode ? MessageCode.minimumWidth : 10, ceil(body.size().width + indent) + 1))
        let leading = end ? width - measure - pad : 42 + pad
        body.append(NSAttributedString(string: "\n", attributes: [.font: NSFont.systemFont(ofSize: KitMetrics.bodySize)]))
        let characters = body.string as NSString
        var start = 0
        while start < body.length {
            let range = characters.paragraphRange(for: .init(location: start, length: 0))
            let paragraph = NSMutableParagraphStyle()
            if let existing = body.attribute(.paragraphStyle, at: start, effectiveRange: nil) as? NSParagraphStyle {
                paragraph.setParagraphStyle(existing)
            }
            paragraph.minimumLineHeight = 21
            paragraph.headIndent += leading
            paragraph.firstLineHeadIndent += leading
            paragraph.tailIndent = end ? -pad : leading + maxWidth
            if start == 0 { paragraph.paragraphSpacingBefore = before }
            body.addAttribute(.paragraphStyle, value: paragraph, range: range)
            start = NSMaxRange(range)
        }
        return body
    }
}
