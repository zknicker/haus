import AppKit

public extension URL {
    var isWebLink: Bool {
        guard let scheme = scheme?.lowercased(), let host, !host.isEmpty else { return false }
        return (scheme == "https" || scheme == "http") && user == nil && password == nil
    }
}

@MainActor private let webLinks = try! NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue)

/// Preserve TextKit selection across emphasis and inline code. Links are separate, actionable targets.
@MainActor public func inlineMarkdown(
    _ source: String, palette: Palette, allowsLink: (URL) -> Bool = { _ in false }
) -> NSAttributedString {
    let options = AttributedString.MarkdownParsingOptions(
        interpretedSyntax: .inlineOnlyPreservingWhitespace)
    let parsed =
        (try? AttributedString(markdown: source, options: options)) ?? AttributedString(source)
    return renderMarkdownRuns(parsed[parsed.startIndex..<parsed.endIndex], font: palette.fonts[0],
                              foreground: palette[.text], palette: palette, allowsLink: allowsLink)
}

@MainActor func renderMarkdownRuns(
    _ parsed: AttributedSubstring, font baseFont: NSFont, foreground: NSColor,
    palette: Palette, preserveSoftBreaks: Bool = false, allowsLink: (URL) -> Bool
) -> NSAttributedString {
    let result = NSMutableAttributedString()
    for run in parsed.runs {
        let intent = run.inlinePresentationIntent ?? []
        let code = intent.contains(.code)
        var font = code ? palette.fonts[6] : baseFont
        if intent.contains(.stronglyEmphasized) {
            font = NSFontManager.shared.convert(font, toHaveTrait: .boldFontMask)
        }
        if intent.contains(.emphasized) {
            font = NSFontManager.shared.convert(font, toHaveTrait: .italicFontMask)
        }
        var attributes: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: foreground]
        if code {
            attributes[.backgroundColor] = palette[.raised]
            attributes[.foregroundColor] = palette[.text]
        }
        if let url = run.link, url.isWebLink || allowsLink(url) {
            attributes[.link] = url
            attributes[.underlineStyle] = NSUnderlineStyle.single.rawValue
        }
        if intent.contains(.strikethrough) {
            attributes[.strikethroughStyle] = NSUnderlineStyle.single.rawValue
        }
        let raw = String(parsed[run.range].characters)
        let text = preserveSoftBreaks && raw == " " && run.markdownSourcePosition == nil ? "\n" : raw
        let start = result.length
        result.append(NSAttributedString(string: text, attributes: attributes))
        guard !code, run.link == nil, text.contains("://") else { continue }
        for match in webLinks.matches(in: text, range: NSRange(text.startIndex..., in: text)) {
            guard let url = match.url, url.isWebLink, let range = Range(match.range, in: text),
                text[range].lowercased().hasPrefix("http") else { continue }
            result.addAttributes([.link: url, .underlineStyle: NSUnderlineStyle.single.rawValue],
                                 range: NSRange(location: start + match.range.location, length: match.range.length))
        }
    }
    return result
}
