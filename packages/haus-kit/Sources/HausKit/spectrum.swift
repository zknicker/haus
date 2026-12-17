import AppKit

#if SWIFT_PACKAGE
    import Display
#endif

extension Raster {
    static func drawSpectrum(_ item: Command, in context: CGContext) {
        let b = item.bounds
        let r = CGFloat(item.radius)
        context.saveGState()
        defer { context.restoreGState() }
        context.addPath(CGPath(roundedRect: b, cornerWidth: r, cornerHeight: r, transform: nil))
        context.clip()
        func ramp(_ colors: [CGColor], vertical: Bool = false) {
            let gradient = CGGradient(
                colorsSpace: CGColorSpace(name: CGColorSpace.sRGB),
                colors: colors as CFArray, locations: nil)!
            context.drawLinearGradient(
                gradient, start: b.origin,
                end: CGPoint(x: vertical ? b.minX : b.maxX, y: vertical ? b.maxY : b.minY), options: [])
        }
        func hue(_ value: CGFloat) -> CGColor {
            NSColor(hue: value, saturation: 1, brightness: 1, alpha: 1).cgColor
        }
        switch item.type {
        case .swatch:
            let rgb = item.value
            context.setFillColor(
                red: CGFloat(rgb >> 16) / 255, green: CGFloat(rgb >> 8 & 255) / 255,
                blue: CGFloat(rgb & 255) / 255, alpha: 1)
            context.fill(b)
        case .colorArea:
            ramp([NSColor.white.cgColor, hue(CGFloat(item.value) / 360)])
            ramp([NSColor.black.withAlphaComponent(0).cgColor, NSColor.black.cgColor], vertical: true)
        case .hue: ramp((0...6).map { hue(CGFloat($0) / 6) })
        default: preconditionFailure()
        }
    }
}
