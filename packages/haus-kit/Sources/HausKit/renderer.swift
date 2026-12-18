import AppKit
import MetalKit

struct Quad {
    var rect: SIMD4<Float>
    var params: SIMD4<Float>
    var color: SIMD4<Float> = .zero
}

@MainActor public final class Renderer {
    public static let colorSpace = CGColorSpace(name: CGColorSpace.sRGB)!
    public let device: MTLDevice
    let queue: MTLCommandQueue
    let pipeline: MTLRenderPipelineState
    var page: MTLTexture?
    var disclosure: Disclosure?
    public let composer = ComposerMotion()
    var replyImage: MTLTexture?
    var fileImage: MTLTexture?
    private var batch: [Quad] = []
    private var palette: Palette?
    private var hidden = IndexSet()
    private var highlighted: CGRect?
    private var composerFocused = false
    let controls = ControlMotion()
    private var layered = IndexSet()
    private var shimmerMask: ActivityMotion.Mask?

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
    public var controlAnimating: Bool { controls.animating }
    public func advanceControls(by seconds: Float) { controls.advance(by: max(0, seconds)) }
    public func finishControlMotion() { controls.finish() }

    public func draw(
        _ scene: any DisplayScene, time: Float, target: MTLTexture, drawable: CAMetalDrawable? = nil,
        animateControls: Bool = false, onFailure: (@Sendable () -> Void)? = nil
    )
        -> MTLCommandBuffer
    {
        let width = Float(scene.size.width)
        let height = Float(scene.size.height)
        var covered = scene.hiddenItems
        if composer.active {
            covered.insert(integersIn: composer.replyGroup)
            covered.insert(integersIn: composer.fileGroup)
        }
        var next = covered
        if composer.active { next.insert(integersIn: composer.group) }
        let contentChanged = page?.width != target.width || page?.height != target.height
        if contentChanged { palette = Palette(scene) }
        let palette = self.palette ?? Palette(scene)
        controls.update(scene, contentChanged: contentChanged || hidden != next,
                        animate: animateControls, revealing: revealing, hiddenItems: covered)
        let visibleControls = controls.hidden.subtracting(next)
        let highlight = scene.hover.flatMap { id in
            scene.controls.first {
                [.popup, .disclosure, .tab].contains($0.semanticRole) && scene.identifier($0) == id
            }?.bounds
        }
        let focused = scene.composerFocused
        if hidden != next || highlighted != highlight || layered != visibleControls || composerFocused != focused {
            composerFocused = focused
            highlighted = highlight
            hidden = next
            layered = visibleControls
            invalidate()
        }
        if page?.width != target.width || page?.height != target.height {
            let desc = MTLTextureDescriptor.texture2DDescriptor(
                pixelFormat: .rgba8Unorm, width: target.width, height: target.height, mipmapped: false)
            desc.storageMode = .shared
            // Quartz and Metal share the page bytes. Each rebuild owns fresh storage
            // so an in-flight frame can keep sampling the previous page.
            let alignment = device.minimumLinearTextureAlignment(for: desc.pixelFormat)
            let stride = (desc.width * 4 + alignment - 1) / alignment * alignment
            desc.usage = .shaderRead
            page = device.makeBuffer(length: stride * desc.height, options: .storageModeShared)?
                .makeTexture(descriptor: desc, offset: 0, bytesPerRow: stride) ?? device.makeTexture(descriptor: desc)!
            if !composer.replyGroup.isEmpty || !composer.active { replyImage = nil }
            fileImage = nil
            Raster.draw(scene, texture: page!, hidden: hidden.union(layered), highlighted: highlighted)
            batch = [Quad(rect: [0, 0, width, height], params: [-1, 0, 0, 0])]
            // Overlays cover underlying effects as well as raster content.
            let start = scene.items.lastIndex { $0.type == .modal } ?? 0
            let effects = scene.items[start...].enumerated().compactMap { offset, item in
                item.type == .shader && item.box.w > 0 && !hidden.contains(start + offset) ? item : nil
            }
            shimmerMask = ActivityMotion.makeMask(
                effects, sceneSize: scene.size, page: page!, device: device, palette: palette)
            batch += effects.map { ActivityMotion.quad($0, palette: palette, highContrast: scene.highContrast) }
        }
        var quads = batch
        var feedback = [ControlMotion.Layer]()
        let scale = CGFloat(target.width) / scene.size.width
        let moving = composerLayers(scene, palette: palette, scale: scale)
        var chrome: [Quad] = []
        if let disclosure { quads.append(disclosure.cover) }
        for target in scene.controls {
            let id = scene.identifier(target)
            if controls.contains(id) {
                if let layer = controls.layer(id, in: scene, palette: palette, device: device, scale: scale,
                                              disclosure: disclosure), !layer.draw.isEmpty { feedback.append(layer) }
                continue
            }
            let focus = id == scene.focusRing
            if !focus && [.editor, .message, .field, .search, .date].contains(target.semanticRole) {
                continue
            }
            let down = id == scene.pressed
            let sticker = target.semanticRole == .check && scene.stickerViews.contains(where: { $0.identifier?.rawValue == id })
            if sticker && !focus { continue }
            let hover = id == scene.hover && !(target.semanticRole == .tab && target.selected != 0)
            if focus || down || hover {
                let frame = scene.controlFrame(target)
                let box = disclosure?.projected(frame.bounds) ?? frame.bounds
                if box.isEmpty { continue }
                chrome.append(
                    Quad(
                        rect: [
                            Float(box.minX) - 3, Float(box.minY) - 3, Float(box.width) + 6, Float(box.height) + 6,
                        ],
                        params: [7, focus ? (scene.highContrast ? 2 : 1) : 0, down ? 1 : 0, frame.radius],
                        color: [Float(frame.curve), 0, 0, 0]))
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
        enc.setVertexBytes(&frame, length: 16, index: 1)
        enc.setFragmentBytes(&frame, length: 16, index: 1)
        enc.setFragmentTexture(page, index: 0)
        enc.setFragmentTexture(disclosure?.previous ?? page, index: 1)
        enc.setFragmentTexture(page, index: 2)
        var maskBounds = shimmerMask?.pixels ?? SIMD4<Float>(0, 0, 1, 1)
        enc.setFragmentBytes(&maskBounds, length: MemoryLayout<SIMD4<Float>>.stride, index: 2)
        enc.setFragmentTexture(shimmerMask?.texture ?? page, index: 3)
        drawQuads(quads, with: enc)
        for layer in moving {
            enc.setFragmentTexture(layer.foreground ?? page, index: 2)
            drawQuads(layer.draw, with: enc)
        }
        if !chrome.isEmpty { drawQuads(chrome, with: enc) }
        for layer in feedback {
            enc.setFragmentTexture(layer.foreground ?? page, index: 2)
            drawQuads(layer.draw, with: enc)
        }
        enc.endEncoding()
        if let drawable { command.present(drawable) }
        if let onFailure {
            command.addCompletedHandler { buffer in
                if buffer.status == .error { onFailure() }
            }
        }
        command.commit()
        return command
    }

    private func drawQuads(_ quads: [Quad], with encoder: MTLRenderCommandEncoder) {
        let length = quads.count * MemoryLayout<Quad>.stride
        if length <= 4096 {
            encoder.setVertexBytes(quads, length: length, index: 0)
        } else {
            encoder.setVertexBuffer(device.makeBuffer(bytes: quads, length: length), offset: 0, index: 0)
        }
        encoder.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4, instanceCount: quads.count)
    }
}
