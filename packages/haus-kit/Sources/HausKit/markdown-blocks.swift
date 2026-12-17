import AppKit

public extension NSAttributedString.Key {
    static let fencedCode = Self("HausFencedCode")
}

/// TextKit can select across this whole document, including the headings,
/// lists and fenced code blocks. Paragraph indents are relative to its host.
@MainActor public func richMarkdown(
    _ source: String, palette: Palette, foreground: NSColor? = nil, allowsLink: (URL) -> Bool = { _ in false }
) -> NSAttributedString {
    let options = AttributedString.MarkdownParsingOptions(
        interpretedSyntax: .full, appliesSourcePositionAttributes: true)
    guard let parsed = try? AttributedString(markdown: source, options: options),
        !parsed.characters.isEmpty else { return inlineMarkdown(source, palette: palette, allowsLink: allowsLink) }
    let color = foreground ?? palette[.text]
    let result = NSMutableAttributedString()
    var lastItem: Int?
    var lastList: Int?
    for (intent, range) in parsed.runs[\.presentationIntent] {
        let components = intent?.components ?? []
        let firstKind = components.first?.kind
        let paragraph = NSMutableParagraphStyle()
        var font = palette.fonts[0]
        var gap: CGFloat = 7
        var marker = ""
        if case .header(let level) = firstKind {
            font = .systemFont(ofSize: CGFloat(level == 1 ? 21 : level == 2 ? 18 : 16), weight: .semibold)
        }
        if let item = listItem(in: components) {
            let depth = min(4, components.filter {
                if case .listItem = $0.kind { return true }
                return false
            }.count - 1)
            paragraph.firstLineHeadIndent = CGFloat(depth) * 14 + 8
            marker = item.itemID == lastItem ? "" : item.marker
            let indent = NSAttributedString(string: item.marker, attributes: [.font: font]).size().width
            paragraph.headIndent = paragraph.firstLineHeadIndent + indent
            if marker.isEmpty { paragraph.firstLineHeadIndent = paragraph.headIndent }
            gap = lastList == item.listID ? 1 : gap
            lastList = item.listID
            lastItem = item.itemID
        } else {
            lastList = nil
        }
        if components.contains(where: { $0.kind == .blockQuote }) {
            paragraph.firstLineHeadIndent += 8
            paragraph.headIndent += 8
            marker = "│ " + marker
        }
        if result.length > 0 {
            result.append(NSAttributedString(string: "\n"))
        }
        paragraph.paragraphSpacingBefore = result.length == 0 ? 0 : gap
        let body = NSMutableAttributedString(string: marker, attributes: [.font: font, .foregroundColor: color])
        var codeRange: NSRange?
        if case .codeBlock(let language) = firstKind {
            let raw = String(parsed[range].characters)
            let code = raw.hasSuffix("\n") ? String(raw.dropLast()) : raw
            paragraph.headIndent += KitMetrics.spacing * 3
            paragraph.firstLineHeadIndent += KitMetrics.spacing * 3
            let label = language.flatMap { $0.isEmpty ? nil : $0 } ?? "Plain text"
            body.append(NSAttributedString(string: label.uppercased() + "\n", attributes: [
                .font: NSFont.systemFont(ofSize: 11, weight: .medium),
                .foregroundColor: palette[.muted],
            ]))
            let start = body.length
            body.append(NSAttributedString(string: code.isEmpty ? "\u{200b}" : code, attributes: [
                .font: NSFont.monospacedSystemFont(ofSize: font.pointSize, weight: .regular),
                .foregroundColor: palette[.text], .fencedCode: code,
            ]))
            codeRange = NSRange(location: start, length: body.length - start)
        } else {
            body.append(renderMarkdownRuns(parsed[range], font: font, foreground: color,
                                           palette: palette, preserveSoftBreaks: true, allowsLink: allowsLink))
        }
        body.addAttribute(.paragraphStyle, value: paragraph, range: NSRange(location: 0, length: body.length))
        if let codeRange {
            let style = NSMutableParagraphStyle()
            style.setParagraphStyle(paragraph)
            style.paragraphSpacingBefore = 0
            body.addAttribute(.paragraphStyle, value: style, range: codeRange)
        }
        result.append(body)
    }
    return result
}

private func listItem(
    in components: [PresentationIntent.IntentType]
) -> (itemID: Int, listID: Int, marker: String)? {
    guard let index = components.firstIndex(where: {
        if case .listItem = $0.kind { return true }
        return false
    }), index + 1 < components.count,
        case .listItem(let ordinal) = components[index].kind else { return nil }
    let list = components[index + 1]
    let marker = list.kind == .orderedList ? "\(ordinal).\u{00a0}" : "•\u{00a0}"
    return (components[index].identity, list.identity, marker)
}
