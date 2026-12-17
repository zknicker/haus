import AppKit
import MetalKit

struct Quad {
    var rect: SIMD4<Float>
    var params: SIMD4<Float>
}

@MainActor public final class Renderer {
    public static let colorSpace = CGColorSpace(name: CGColorSpace.sRGB)!
    public let device: MTLDevice
    let queue: MTLCommandQueue
    let pipeline: MTLRenderPipelineState
    var page: MTLTexture?
    var disclosure: Disclosure?
    private var batch: [Quad] = []
    private var hidden = IndexSet()
    private var highlighted: CGRect?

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
        let next = scene.hiddenItems
        let highlight = scene.hover.flatMap { id in
            scene.controls.first {
                [.popup, .disclosure, .tab].contains($0.semanticRole) && scene.identifier($0) == id
            }?.bounds
        }
        if hidden != next || highlighted != highlight {
            highlighted = highlight
            hidden = next
            invalidate()
        }
        if page?.width != target.width || page?.height != target.height {
            let desc = MTLTextureDescriptor.texture2DDescriptor(
                pixelFormat: .rgba8Unorm, width: target.width, height: target.height, mipmapped: false)
            desc.storageMode = .shared
            page = device.makeTexture(descriptor: desc)!
            Raster.draw(scene, texture: page!, hidden: hidden, highlighted: highlighted)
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
        if let disclosure { quads.append(disclosure.cover) }
        for target in scene.controls {
            let id = scene.identifier(target)
            let focus = id == scene.focusRing
            if !focus && [.editor, .message, .field, .search, .date].contains(target.semanticRole) {
                continue
            }
            let down = id == scene.pressed
            let hover = id == scene.hover && !(target.semanticRole == .tab && target.selected != 0)
            if focus || down || hover {
                let frame = scene.controlFrame(target)
                let box = disclosure?.projected(frame.bounds) ?? frame.bounds
                if box.isEmpty { continue }
                quads.append(
                    Quad(
                        rect: [
                            Float(box.minX) - 3, Float(box.minY) - 3, Float(box.width) + 6, Float(box.height) + 6,
                        ],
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
        enc.setFragmentTexture(disclosure?.previous ?? page, index: 1)
        enc.drawPrimitives(
            type: .triangleStrip, vertexStart: 0, vertexCount: 4, instanceCount: quads.count)
        enc.endEncoding()
        if let drawable { command.present(drawable) }
        command.commit()
        return command
    }
}
