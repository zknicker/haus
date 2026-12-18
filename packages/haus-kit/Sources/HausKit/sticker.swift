import AppKit
import CoreImage

/// Rasterize once at the size used by Haus's SVG die-cut filter. Keep the alpha of
/// the actual glyph, including interior holes and the spaces in composite emoji.
@MainActor enum StickerFace {
    private static let cache = NSCache<NSString, NSImage>()
    private static let filter = CIContext(options: [.workingColorSpace: NSNull()])

    static func image(_ emoji: String, edge: NSColor) -> NSImage {
        let key = "\(edge) / \(emoji)" as NSString
        if let result = cache.object(forKey: key) { return result }
        let side = 304
        let box = CGRect(x: 0, y: 0, width: side, height: side)
        let bitmap = CGContext(data: nil, width: side, height: side, bitsPerComponent: 8,
                               bytesPerRow: 0, space: Renderer.colorSpace,
                               bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(cgContext: bitmap, flipped: false)
        let style: [NSAttributedString.Key: Any] = [.font: NSFont.systemFont(ofSize: 160)]
        let glyph = emoji as NSString
        let size = glyph.size(withAttributes: style)
        glyph.draw(at: .init(x: box.midX - size.width / 2, y: box.midY - size.height / 2), withAttributes: style)
        NSGraphicsContext.restoreGraphicsState()

        let source = CIImage(cgImage: bitmap.makeImage()!)
        let grow = source.applyingGaussianBlur(sigma: 8)
        let mask = grow.applyingFilter("CIColorMatrix", parameters: [
            "inputAVector": CIVector(x: 0, y: 0, z: 0, w: 16),
            "inputBiasVector": CIVector(x: 0, y: 0, z: 0, w: -0.35),
        ]).applyingFilter("CIColorClamp")
        func flood(_ color: NSColor, through alpha: CIImage) -> CIImage {
            CIImage(color: CIColor(cgColor: color.cgColor)).applyingFilter("CISourceInCompositing",
                parameters: [kCIInputBackgroundImageKey: alpha])
        }
        let shadow = flood(.black.withAlphaComponent(0.12), through: mask.applyingGaussianBlur(sigma: 5))
            .transformed(by: .init(translationX: 0, y: -5))
        let cut = flood(edge, through: mask).composited(over: shadow)
        let pixels = filter.createCGImage(source.composited(over: cut), from: box)!
        let image = NSImage(cgImage: pixels, size: box.size)
        cache.totalCostLimit = 24 * 1024 * 1024
        cache.setObject(image, forKey: key, cost: pixels.bytesPerRow * pixels.height)
        return image
    }

    static func draw(_ image: NSImage, opacity: CGFloat = 1) {
        // Electron offsets the padded 336 px line by 52%.
        image.draw(in: CGRect(x: -19, y: -19.84, width: 38, height: 38), from: .zero,
                   operation: .sourceOver, fraction: opacity, respectFlipped: true, hints: nil)
    }
}

/// Paint only. The host's original button remains the hit target and accessible element.
@MainActor public final class KitSticker: NSView {
    private var image: NSImage?
    private var burst: StickerBurst?
    private var age: CGFloat = 2
    private var slot = 0
    private var slide = StickerTween()
    private var lift = StickerTween()
    private var pressed = false

    public override var isFlipped: Bool { true }
    public override func hitTest(_ point: NSPoint) -> NSView? { nil }
    private var entering: Bool { stamping && age >= 0 && age < StickerTween.stampDuration }
    private var depth: (Int, CGFloat) {
        if entering { return (2, -age) }
        return lift.to > 0 ? (1, 0) : (0, CGFloat(slot))
    }
    public var stamping: Bool { burst != nil }
    public var animating: Bool { stamping || slide.active || lift.active }

    public func configure(_ emoji: String, palette: Palette, index: Int) {
        setAccessibilityElement(false)
        image = StickerFace.image(emoji, edge: palette[.reaction_diecut])
        slot = index
        needsDisplay = true
    }

    public func stamp(key: String, palette: Palette, delay: CGFloat = 0) {
        burst = StickerBurst(key: key, palette: palette)
        age = -delay
        orderStickers()
        resize()
    }

    public func place(in rect: CGRect, raised: Bool, down: Bool, animate: Bool) {
        defer { orderStickers() }
        let next: CGFloat = raised ? 1 : 0
        if !animate && animating { finish() }
        if !frame.isEmpty && frame.midX == rect.midX && frame.midY == rect.midY && lift.to == next && pressed == down { return }
        let displacement = frame.midX - rect.midX
        if animate && !frame.isEmpty && displacement != 0 {
            slide = StickerTween(from: slide.value + displacement, to: 0, duration: 0.35, spring: true)
        }
        if lift.to != next { lift = StickerTween(from: lift.value, to: next, duration: animate ? 0.2 : 0) }
        pressed = down
        resize(center: CGPoint(x: rect.midX, y: rect.midY))
    }

    public func finish() {
        burst = nil
        slide = StickerTween()
        lift = StickerTween(from: lift.to, to: lift.to)
        orderStickers()
        resize()
    }

    public func advance(by seconds: CGFloat) {
        guard animating else { return }
        let wasEntering = entering
        age += seconds
        if age >= 1.22 { burst = nil }
        if entering != wasEntering { orderStickers() }
        slide.time += seconds
        lift.time += seconds
        resize()
    }

    // AppKit paints in subview order. Leave the buttons and their focus order alone.
    private func orderStickers() {
        guard let host = superview else { return }
        var views = host.subviews
        let faces = views.compactMap { $0 as? KitSticker }
        guard faces.count > 1 else { return }
        let ordered = faces.sorted { $0.depth < $1.depth }
        guard ordered != faces else { return }
        let slots = views.indices.filter { views[$0] is KitSticker }
        for (slot, face) in zip(slots, ordered) { views[slot] = face }
        host.subviews = views
    }

    private func resize(center: CGPoint? = nil) {
        let p = center ?? CGPoint(x: frame.midX, y: frame.midY)
        let r: CGFloat = burst != nil ? 156 : slide.active ? 96 : 24
        frame = CGRect(x: p.x - r, y: p.y - r, width: r*2, height: r*2)
        needsDisplay = true
    }

    public override func draw(_ dirtyRect: NSRect) {
        guard let ctx = NSGraphicsContext.current?.cgContext, let image else { return }
        ctx.saveGState()
        defer { ctx.restoreGState() }
        ctx.translateBy(x: bounds.midX + slide.value, y: bounds.midY - lift.value * 4)
        let scale = (1 + 0.12 * lift.value) * (pressed ? 0.90 : 1)
        ctx.scaleBy(x: scale, y: scale)
        var opacity: CGFloat = 1
        if let burst {
            guard age > 0 else { return }
            ctx.translateBy(x: 0, y: burst.impact(at: age))
            burst.draw(in: ctx, age: age)
            opacity = StickerTween.stamp(in: ctx, age: age)
        }
        ctx.rotate(by: (slot.isMultiple(of: 2) ? -8 : 8) * .pi / 180)
        ctx.interpolationQuality = .high
        StickerFace.draw(image, opacity: opacity)
    }
}
