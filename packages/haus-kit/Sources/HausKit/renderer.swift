import AppKit
import MetalKit

struct Quad {
    var rect: SIMD4<Float>
    var params: SIMD4<Float>
}

@MainActor public final class Renderer {
    public let device: MTLDevice
    let queue: MTLCommandQueue
    let pipeline: MTLRenderPipelineState
    private var page: MTLTexture?
    private var batch: [Quad] = []

    public init() throws {
        guard let device = MTLCreateSystemDefaultDevice(), let queue = device.makeCommandQueue() else {
            throw RendererError.noGPU
        }
        self.device = device
        self.queue = queue
        let url =
            Bundle.main.url(forResource: "kit", withExtension: "metallib")
            ?? URL(fileURLWithPath: ".build/kit.metallib")
        let library = try device.makeLibrary(URL: url)
        let d = MTLRenderPipelineDescriptor()
        d.vertexFunction = library.makeFunction(name: "place")
        d.fragmentFunction = library.makeFunction(name: "paint")
        let color = d.colorAttachments[0]!
        color.pixelFormat = .bgra8Unorm
        color.isBlendingEnabled = true
        color.sourceRGBBlendFactor = .one
        color.sourceAlphaBlendFactor = .one
        color.destinationRGBBlendFactor = .oneMinusSourceAlpha
        color.destinationAlphaBlendFactor = .oneMinusSourceAlpha
        pipeline = try device.makeRenderPipelineState(descriptor: d)
    }

    public func invalidate() { page = nil }

    public func draw(
        _ scene: any DisplayScene, time: Float, target: MTLTexture, drawable: CAMetalDrawable? = nil
    )
        -> MTLCommandBuffer
    {
        let width = Float(scene.size.width)
        let height = Float(scene.size.height)
        if page?.width != target.width || page?.height != target.height {
            let desc = MTLTextureDescriptor.texture2DDescriptor(
                pixelFormat: .rgba8Unorm, width: target.width, height: target.height, mipmapped: false)
            desc.storageMode = .shared
            page = device.makeTexture(descriptor: desc)!
            Raster.draw(scene, texture: page!)
            batch = [Quad(rect: [0, 0, width, height], params: [-1, 0, 0, 0])]
            // Overlays cover underlying effects as well as raster content.
            let start = scene.items.lastIndex { $0.type == .modal } ?? 0
            for item in scene.items[start...] where item.type == .shader && item.box.w > 0 {
                let b = item.box
                batch.append(
                    Quad(
                        rect: [b.x, b.y, b.w, b.h],
                        params: [
                            Float(item.option), Float(item.value / 10), Float(item.value % 10), item.radius,
                        ]))
            }
        }
        var quads = batch
        for target in scene.controls {
            let focus = scene.identifier(target) == scene.focus
            if !focus && [.editor, .message, .field, .search, .date].contains(target.semanticRole) {
                continue
            }
            let down = scene.identifier(target) == scene.pressed
            if focus || down || scene.identifier(target) == scene.hover {
                let frame =
                    scene.items.last { $0.type == .fieldFrame && $0.option == target.option } ?? target
                let b = frame.box
                quads.append(
                    Quad(
                        rect: [b.x - 3, b.y - 3, b.w + 6, b.h + 6],
                        params: [7, focus ? (scene.highContrast ? 2 : 1) : 0, down ? 1 : 0, frame.radius]))
            }
        }
        var frame = SIMD4<Float>(width, height, time, Float(scene.light))
        let command = queue.makeCommandBuffer()!
        let pass = MTLRenderPassDescriptor()
        pass.colorAttachments[0].texture = target
        pass.colorAttachments[0].loadAction = .dontCare
        pass.colorAttachments[0].storeAction = .store
        let enc = command.makeRenderCommandEncoder(descriptor: pass)!
        enc.setRenderPipelineState(pipeline)
        enc.setVertexBytes(quads, length: quads.count * MemoryLayout<Quad>.stride, index: 0)
        enc.setVertexBytes(&frame, length: 16, index: 1)
        enc.setFragmentBytes(&frame, length: 16, index: 1)
        enc.setFragmentTexture(page, index: 0)
        enc.drawPrimitives(
            type: .triangleStrip, vertexStart: 0, vertexCount: 4, instanceCount: quads.count)
        enc.endEncoding()
        if let drawable { command.present(drawable) }
        command.commit()
        return command
    }
}
