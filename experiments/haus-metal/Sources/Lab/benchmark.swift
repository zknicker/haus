import AppKit
import Bridge
import MetalKit

@MainActor func benchmark(_ renderer: Renderer, _ app: Workbench) throws {
  let desc = MTLTextureDescriptor.texture2DDescriptor(
    pixelFormat: .bgra8Unorm, width: 2160, height: 1400, mipmapped: false)
  desc.usage = [.renderTarget, .shaderRead]
  desc.storageMode = .shared
  guard let target = renderer.device.makeTexture(descriptor: desc) else { throw LabError.noDevice }
  try checkScenes()
  var times = [Double]()
  for i in 0..<330 {
    try autoreleasepool {
      haus_scroll(&app.workspace, 500, 6)
      let start = CACurrentMediaTime()
      let command = renderer.draw(app, into: target, time: Float(i) / 120)
      command.waitUntilCompleted()
      guard command.status == .completed else { throw command.error ?? LabError.frameFailed }
      if i >= 30 { times.append((CACurrentMediaTime() - start) * 1000) }
    }
  }
  times.sort()
  let name = app.swiftLayout ? "swift" : "odin"
  print("\(name) 300 serial frames in ms, p50 \(times[150]), p95 \(times[285]), max \(times.last!)")
  guard
    let image = CIImage(mtlTexture: target, options: [.colorSpace: CGColorSpaceCreateDeviceRGB()])?
      .oriented(.downMirrored)
  else { throw LabError.frameFailed }
  try CIContext().writePNGRepresentation(
    of: image, to: URL(fileURLWithPath: ".build/\(name).png"),
    format: .RGBA8, colorSpace: CGColorSpaceCreateDeviceRGB())
}

// Compare output before sampling. Keep normal frames free of benchmark instrumentation.
@MainActor private func checkScenes() throws {
  let odin = Workbench(demo: true, swiftLayout: false)
  let swift = Workbench(demo: true, swiftLayout: true)
  for offset: Float in [0, 0.5, 103, 7_199_000, 10000] {
    for model in [odin, swift] {
      model.click(x: 24, y: 169)
      haus_scroll(&model.workspace, 12, offset)
      haus_scroll(&model.workspace, 500, offset)
    }
    var a = [Paint]()
    var b = [Paint]()
    odin.frame(time: 2.5) { a = Array($0) }
    swift.frame(time: 2.5) { b = Array($0) }
    guard a.count == b.count else { throw LabError.frameFailed }
    for (x, y) in zip(a, b) {
      guard x.x == y.x, x.y == y.y, x.width == y.width, x.height == y.height,
        x.kind == y.kind, x.role == y.role, x.index == y.index, x.clip == y.clip,
        abs(x.phase - y.phase) < 0.00001
      else { throw LabError.frameFailed }
    }
  }
  print("Odin and Swift scene parity passed")
}
