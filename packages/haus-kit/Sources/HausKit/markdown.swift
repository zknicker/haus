import AppKit

/// Preserve TextKit selection across emphasis and inline code. Links are separate, actionable targets.
@MainActor func inlineMarkdown(_ source: String, palette: Palette) -> NSAttributedString {
    let options = AttributedString.MarkdownParsingOptions(
        interpretedSyntax: .inlineOnlyPreservingWhitespace)
    let parsed =
        (try? AttributedString(markdown: source, options: options)) ?? AttributedString(source)
    let result = NSMutableAttributedString()
    for run in parsed.runs {
        let intent = run.inlinePresentationIntent ?? []
        let code = intent.contains(.code)
        var font = palette.fonts[code ? 6 : 0]
        if intent.contains(.stronglyEmphasized) {
            font = NSFontManager.shared.convert(font, toHaveTrait: .boldFontMask)
        }
        if intent.contains(.emphasized) {
            font = NSFontManager.shared.convert(font, toHaveTrait: .italicFontMask)
        }
        var attributes: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: palette[.text]]
        if code { attributes[.backgroundColor] = palette[.raised] }
        if intent.contains(.strikethrough) {
            attributes[.strikethroughStyle] = NSUnderlineStyle.single.rawValue
        }
        result.append(
            NSAttributedString(string: String(parsed[run.range].characters), attributes: attributes))
    }
    return result
}
