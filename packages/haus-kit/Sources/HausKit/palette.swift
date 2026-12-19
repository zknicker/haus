import AppKit

extension KitMetrics {
    public static func identityRadius(for size: CGFloat) -> CGFloat { radius * size / 16 }

    public static func labelWidth(_ title: String, points: CGFloat = 13) -> Float {
        let font = NSFont.systemFont(ofSize: points)
        return Float(ceil((title as NSString).size(withAttributes: [.font: font]).width))
    }
}

@MainActor public struct Palette {
    let colors: [NSColor]
    let fonts: [NSFont]

    public init(_ scene: any DisplayScene) {
        var colors = (scene.light == 0 ? Theme.dark : Theme.light).map { rgb in
            NSColor(
                srgbRed: CGFloat(rgb >> 24) / 255, green: CGFloat(rgb >> 16 & 255) / 255,
                blue: CGFloat(rgb >> 8 & 255) / 255, alpha: CGFloat(rgb & 255) / 255)
        }
        if scene.highContrast {
            for ink in [Theme.Ink.muted, .focus] {
                colors[ink.rawValue] = colors[Theme.Ink.text.rawValue]
            }
            for ink in [Theme.Ink.line, .outline, .field_border, .composer_focus] {
                colors[ink.rawValue] = colors[Theme.Ink.text.rawValue].withAlphaComponent(0.6)
            }
        }
        self.colors = colors
        let weights: [NSFont.Weight] = [
            .regular, .medium, .medium, .bold, .semibold, .semibold, .medium, .regular, .semibold,
            .regular, .medium,
        ]
        fonts = Theme.sizes.enumerated().map { index, size in
            let points = size * scene.textScale
            return index == 6
                ? .monospacedSystemFont(ofSize: points, weight: weights[index])
                : .systemFont(ofSize: points, weight: weights[index])
        }
    }

    public subscript(_ ink: Theme.Ink) -> NSColor { colors[ink.rawValue] }
}
