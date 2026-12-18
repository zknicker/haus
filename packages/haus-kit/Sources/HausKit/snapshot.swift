import AppKit
import MetalKit

extension Renderer {
    /// A deterministic two-times capture of the same display list and native views as the window.
    public func snapshot(_ scene: any DisplayScene, time: Float, overlays: [NSView] = [], crop: CGRect? = nil,
                         animateControls: Bool = false)
        throws -> Data
    {
        let d = MTLTextureDescriptor.texture2DDescriptor(
            pixelFormat: .bgra8Unorm, width: Int(scene.size.width * 2), height: Int(scene.size.height * 2),
            mipmapped: false)
        d.usage = [.renderTarget, .shaderRead]
        d.storageMode = .shared
        guard let texture = device.makeTexture(descriptor: d) else { throw RendererError.capture }
        let buffer = draw(scene, time: time, target: texture, animateControls: animateControls)
        buffer.waitUntilCompleted()
        let color = Renderer.colorSpace
        guard buffer.status == .completed,
            let image = CIImage(mtlTexture: texture, options: [.colorSpace: color])?.oriented(.downMirrored),
            let base = CIContext().createCGImage(image, from: image.extent)
        else { throw RendererError.capture }
        let bitmap = NSBitmapImageRep(cgImage: base)
        guard let context = NSGraphicsContext(bitmapImageRep: bitmap) else { throw RendererError.capture }
        let faces = scene.stickerViews.first?.superview?.subviews.compactMap { $0 as? KitSticker } ?? []
        for view in overlays + faces where !view.isHiddenOrHasHiddenAncestor {
            guard let layer = view.bitmapImageRepForCachingDisplay(in: view.bounds) else {
                throw RendererError.capture
            }
            view.cacheDisplay(in: view.bounds, to: layer)
            guard let content = layer.cgImage else { throw RendererError.capture }
            let frame = view.frame
            context.cgContext.draw(
                content,
                in: CGRect(
                    x: frame.minX * 2, y: (scene.size.height - frame.maxY) * 2,
                    width: frame.width * 2, height: frame.height * 2))
        }
        let output: NSBitmapImageRep
        if let crop {
            guard let image = bitmap.cgImage?.cropping(to: crop.applying(.init(scaleX: 2, y: 2))) else {
                throw RendererError.capture
            }
            output = NSBitmapImageRep(cgImage: image)
        } else {
            output = bitmap
        }
        guard let png = output.representation(using: .png, properties: [:]) else { throw RendererError.capture }
        return png
    }
}
