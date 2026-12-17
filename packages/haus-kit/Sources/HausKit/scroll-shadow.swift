import AppKit

#if SWIFT_PACKAGE
    import Display
#endif

extension Raster {
    static func drawScrollShadow(_ command: Command, color: NSColor, in context: CGContext) {
        let rect = command.bounds
        let size = min(rect.width / 2, CGFloat(command.radius))
        guard command.selected != 0, size > 0,
            let fade = CGGradient(
                colorsSpace: Renderer.colorSpace,
                colors: [color.cgColor, color.withAlphaComponent(0).cgColor] as CFArray,
                locations: [0, 1])
        else { return }

        for edge in [1, 2] where Int(command.selected) & edge != 0 {
            let leading = edge == 1
            let start = leading ? rect.minX : rect.maxX
            let end = leading ? start + size : start - size
            context.saveGState()
            context.clip(to: CGRect(x: min(start, end), y: rect.minY, width: size, height: rect.height))
            context.drawLinearGradient(fade, start: CGPoint(x: start, y: rect.midY),
                                       end: CGPoint(x: end, y: rect.midY), options: [])
            context.restoreGState()
        }
    }
}
