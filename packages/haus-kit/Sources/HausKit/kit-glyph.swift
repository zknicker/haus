import AppKit

/// Paths from the bundled Haus icon catalogs. Only their keys come from the Server.
public enum KitGlyph {
    public struct Path: Decodable, Sendable {
        let d: String
        let strokeWidth: CGFloat?
        let cap, join, rule: String?

        init(d: String, strokeWidth: CGFloat? = nil, cap: String? = nil, join: String? = nil, rule: String? = nil) {
            self.d = d
            self.strokeWidth = strokeWidth
            self.cap = cap
            self.join = join
            self.rule = rule
        }
    }

    static func symbol(_ name: String, size: CGFloat, ink: NSColor) -> NSImage? {
        guard let paths = icons[name], let rgb = ink.usingColorSpace(.sRGB) else { return nil }
        let image = render(paths, color: rgb)
        image?.size = CGSize(width: size, height: size)
        return image
    }

    public static func project(_ paths: [Path]?, color: NSColor) -> NSImage? {
        render(paths ?? icons["HashtagIcon"]!, color: color, weight: paths == nil ? 2 : nil)
    }

    private static func render(_ glyph: [Path], color: NSColor, weight: CGFloat? = nil) -> NSImage? {
        let hex = String(format: "#%02X%02X%02X", Int((color.redComponent * 255).rounded()),
                         Int((color.greenComponent * 255).rounded()), Int((color.blueComponent * 255).rounded()))
        let paths = glyph.map { path in
            if let width = path.strokeWidth {
                return #"<path d="\#(path.d)" fill="none" stroke="\#(hex)" stroke-width="\#(weight ?? width)" "#
                    + #"stroke-linecap="\#(path.cap ?? "butt")" stroke-linejoin="\#(path.join ?? "miter")"/>"#
            }
            return #"<path d="\#(path.d)" fill="\#(hex)" fill-rule="\#(path.rule ?? "nonzero")"/>"#
        }
        let document = #"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">"#
            + #"<g opacity="\#(color.alphaComponent)">"# + paths.joined() + "</g></svg>"
        return NSImage(data: Data(document.utf8))
    }
}
