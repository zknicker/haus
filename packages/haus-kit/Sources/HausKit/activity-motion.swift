import AppKit
import Metal

#if SWIFT_PACKAGE
    import Display
#endif

@MainActor enum ActivityMotion {
    static let dots: Int32 = 8
    static let shimmer: Int32 = 9

    struct Mask {
        var texture: MTLTexture
        var pixels: SIMD4<Float>
    }

    static func quad(_ item: Command, palette: Palette, highContrast: Bool) -> Quad {
        let b = item.box
        let rect = SIMD4<Float>(b.x, b.y, b.w, b.h)
        guard item.option == dots || item.option == shimmer else {
            return Quad(
                rect: rect, params: [Float(item.option), Float(item.value / 10), Float(item.value % 10), item.radius])
        }
        let ink = palette.colors[Int(item.ink)]
        return Quad(
            rect: rect, params: [Float(item.option), highContrast ? 1 : 0, 0, 0],
            color: [Float(ink.redComponent), Float(ink.greenComponent), Float(ink.blueComponent), 1])
    }

    static func makeMask(
        _ effects: [Command], sceneSize: CGSize, page: MTLTexture, device: MTLDevice, palette: Palette
    ) -> Mask? {
        let labels = effects.filter { $0.option == shimmer && !$0.bounds.isEmpty }
        guard !labels.isEmpty else { return nil }
        let scale = CGAffineTransform(
            scaleX: CGFloat(page.width) / sceneSize.width, y: CGFloat(page.height) / sceneSize.height)
        let pixels = labels.reduce(CGRect.null) { $0.union($1.bounds.applying(scale)) }.integral
        let w = Int(pixels.width)
        let h = Int(pixels.height)
        let desc = MTLTextureDescriptor.texture2DDescriptor(
            pixelFormat: .rgba8Unorm, width: w, height: h, mipmapped: false)
        desc.storageMode = .shared
        guard let texture = device.makeTexture(descriptor: desc),
            let context = CGContext(
                data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                space: Renderer.colorSpace, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
        else { return nil }
        context.translateBy(x: -pixels.minX, y: pixels.maxY)
        context.scaleBy(x: scale.a, y: -scale.d)
        NSGraphicsContext.saveGraphicsState()
        defer { NSGraphicsContext.restoreGraphicsState() }
        NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: true)
        for item in labels {
            context.saveGState()
            context.clip(to: item.bounds)
            Raster.drawLabel(item.title, in: item.bounds, font: palette.fonts[Int(item.value)], ink: .white)
            context.restoreGState()
        }
        texture.replace(
            region: MTLRegionMake2D(0, 0, w, h), mipmapLevel: 0, withBytes: context.data!,
            bytesPerRow: w * 4)
        return Mask(texture: texture, pixels: [Float(pixels.minX), Float(pixels.minY), Float(w), Float(h)])
    }
}
