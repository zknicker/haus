import AppKit

/// Shared sticker face for the transcript and Gallery. Trace the emoji's alpha, not its box.
@MainActor public enum KitSticker {
    public static func draw(_ emoji: String, in rect: CGRect, index: Int, pressed: Bool = false) {
        NSGraphicsContext.saveGraphicsState()
        defer { NSGraphicsContext.restoreGraphicsState() }
        let transform = NSAffineTransform()
        transform.translateX(by: rect.midX, yBy: rect.midY)
        transform.rotate(byDegrees: index.isMultiple(of: 2) ? -8 : 8)
        transform.scale(by: pressed ? 0.90 : 1)
        transform.concat()
        let text = emoji as NSString
        let style: [NSAttributedString.Key: Any] = [.font: NSFont.systemFont(ofSize: 19)]
        let size = text.size(withAttributes: style)
        let point = CGPoint(x: -size.width/2, y: -size.height/2)
        let shadow = NSShadow()
        shadow.shadowColor = .white
        for i in 0..<8 {
            let angle = CGFloat(i) * .pi / 4
            shadow.shadowOffset = .init(width: 1.5 * cos(angle), height: 1.5 * sin(angle))
            shadow.set()
            text.draw(at: point, withAttributes: style)
        }
    }
}
