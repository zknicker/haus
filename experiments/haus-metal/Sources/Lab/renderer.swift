import AppKit
import Bridge
import MetalKit

@MainActor final class Renderer {
  let device: MTLDevice
  private let queue: MTLCommandQueue
  private let pipeline: MTLRenderPipelineState
  private let labels = NSCache<NSString, AnyObject>()
  private let blank: MTLTexture

  init() throws {
    guard let gpu = MTLCreateSystemDefaultDevice(), let queue = gpu.makeCommandQueue() else {
      throw LabError.noDevice
    }
    device = gpu
    self.queue = queue
    let url = Bundle.main.url(forResource: "surface", withExtension: "metallib")
      ?? URL(fileURLWithPath: ".build/surface.metallib")
    let library = try gpu.makeLibrary(URL: url)
    let descriptor = MTLRenderPipelineDescriptor()
    descriptor.vertexFunction = library.makeFunction(name: "surfaceVertex")
    descriptor.fragmentFunction = library.makeFunction(name: "material")
    let color = descriptor.colorAttachments[0]!
    color.pixelFormat = .bgra8Unorm
    color.isBlendingEnabled = true
    color.sourceRGBBlendFactor = .one
    color.sourceAlphaBlendFactor = .one
    color.destinationRGBBlendFactor = .oneMinusSourceAlpha
    color.destinationAlphaBlendFactor = .oneMinusSourceAlpha
    pipeline = try gpu.makeRenderPipelineState(descriptor: descriptor)
    labels.totalCostLimit = 16 * 1024 * 1024
    blank = gpu.makeTexture(
      descriptor: .texture2DDescriptor(
        pixelFormat: .bgra8Unorm,
        width: 1, height: 1, mipmapped: false))!
  }

  @discardableResult
  func draw(
    _ app: Workbench, into target: MTLTexture, time: Float,
    drawable: CAMetalDrawable? = nil
  ) -> MTLCommandBuffer {
    let buffer = queue.makeCommandBuffer()!
    let pass = MTLRenderPassDescriptor()
    pass.colorAttachments[0].texture = target
    pass.colorAttachments[0].loadAction = .clear
    pass.colorAttachments[0].storeAction = .store
    pass.colorAttachments[0].clearColor = MTLClearColorMake(0.036, 0.036, 0.036, 1)
    let encoder = buffer.makeRenderCommandEncoder(descriptor: pass)!
    encoder.setRenderPipelineState(pipeline)
    let scale = target.height / 700
    let clips = [
      MTLScissorRect(x: 0, y: 0, width: target.width, height: target.height),
      MTLScissorRect(x: 0, y: 98 * scale, width: 240 * scale, height: 552 * scale),
      MTLScissorRect(x: 240 * scale, y: 202 * scale, width: 840 * scale, height: 432 * scale),
    ]
    app.frame(time: time) { commands in
      for p in commands {
        var box = SIMD4<Float>(p.x, p.y, p.width, p.height)
        if p.primitive == .meter {
          guard app.demo else { continue }
          box.w = 2 + 24 * p.phase
          box.y -= box.w / 2
        }
        let seed =
          p.primitive == .avatar && p.meaning == .author ? app.avatarSeed(Int(p.index)) : p.phase
        var info = SIMD4<Float>(Float(p.kind), seed, time, Float(p.role))
        encoder.setScissorRect(clips[Int(p.clip)])
        encoder.setVertexBytes(&box, length: 16, index: 0)
        encoder.setFragmentBytes(&info, length: 16, index: 0)
        encoder.setFragmentTexture(p.primitive == .text ? label(app.label(p), p) : blank, index: 0)
        encoder.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4)
      }
    }
    encoder.endEncoding()
    if let drawable { buffer.present(drawable) }
    buffer.commit()
    return buffer
  }

  private func label(_ value: String, _ p: Paint) -> MTLTexture {
    let text = String(value.prefix(256)).replacingOccurrences(of: "\n", with: " ")
    let key = "\(p.role):\(p.width):\(text)" as NSString
    if let texture = labels.object(forKey: key) as? MTLTexture { return texture }
    let width = Int(p.width) * 2
    let height = Int(p.height) * 2
    let context = CGContext(
      data: nil, width: width, height: height, bitsPerComponent: 8,
      bytesPerRow: width * 4, space: CGColorSpaceCreateDeviceRGB(),
      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    context.scaleBy(x: 2, y: 2)
    let title = p.meaning == .brand || p.meaning == .heading
    let quiet = [Role.directory, .status, .count].contains(p.meaning)
    let font = NSFont.systemFont(
      ofSize: title ? 22 : quiet ? 12 : 14,
      weight: title || p.meaning == .author ? .semibold : .regular)
    let color = NSColor(white: quiet ? 0.62 : p.meaning == .body ? 0.81 : 0.98, alpha: 1)
    let attributes: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: color]
    let line = CTLineCreateWithAttributedString(
      NSAttributedString(string: text, attributes: attributes))
    let end = CTLineCreateWithAttributedString(
      NSAttributedString(string: "…", attributes: attributes))
    context.textPosition = CGPoint(x: 0, y: 16 - (font.ascender + font.descender) / 2)
    CTLineDraw(CTLineCreateTruncatedLine(line, Double(p.width), .end, end) ?? line, context)
    let texture = device.makeTexture(
      descriptor: .texture2DDescriptor(
        pixelFormat: .rgba8Unorm,
        width: width, height: height, mipmapped: false))!
    texture.replace(
      region: MTLRegionMake2D(0, 0, width, height), mipmapLevel: 0,
      withBytes: context.data!, bytesPerRow: width * 4)
    labels.setObject(texture, forKey: key, cost: width * height * 4)
    return texture
  }
}
