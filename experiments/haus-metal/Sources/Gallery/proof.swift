import AppKit
import MetalKit

@MainActor struct Proof {
    let view: GalleryView
    let destination: URL
    var scene: Scene { view.scene }
    init(_ view: GalleryView) {
        self.view = view
        destination = URL(
            fileURLWithPath: ProcessInfo.processInfo.environment["GALLERY_OUTPUT"] ?? ".build/proof")
    }
    func run() throws {
        try FileManager.default.createDirectory(at: destination, withIntermediateDirectories: true)
        if let index = CommandLine.arguments.firstIndex(of: "--drive") {
            try drive(Array(CommandLine.arguments.dropFirst(index + 1)))
        } else {
            try verify()
        }
        print("Evidence", destination.path)
    }

    func click(_ control: Command, fraction: Double = 0.5) throws {
        let rect = control.bounds
        let point = CGPoint(x: rect.minX + rect.width * fraction, y: rect.midY)
        let location = view.convert(point, to: nil)
        guard scene.hit(point)?.id == control.id else {
            throw GalleryError.failed("Occluded \(control.title)")
        }
        for kind in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
            guard
                let event = NSEvent.mouseEvent(
                    with: kind, location: location, modifierFlags: [], timestamp: 0, windowNumber: 0,
                    context: nil, eventNumber: 1, clickCount: 1, pressure: 1)
            else { throw GalleryError.failed("Input") }
            if kind == .leftMouseDown { view.mouseDown(with: event) } else { view.mouseUp(with: event) }
        }
        print("Click", control.title)
    }

    func save(_ name: String) throws {
        let d = MTLTextureDescriptor.texture2DDescriptor(
            pixelFormat: .bgra8Unorm, width: Int(scene.size.width * 2), height: Int(scene.size.height * 2),
            mipmapped: false)
        d.usage = [.renderTarget, .shaderRead]
        d.storageMode = .shared
        let texture = view.renderer.device.makeTexture(descriptor: d)!
        let buffer = view.renderer.draw(scene, time: 1.25, target: texture)
        buffer.waitUntilCompleted()
        let color = CGColorSpaceCreateDeviceRGB()
        guard buffer.status == .completed,
            let image = CIImage(mtlTexture: texture, options: [.colorSpace: color])?.oriented(.downMirrored)
        else { throw GalleryError.failed("Render \(name)") }
        try CIContext().writePNGRepresentation(
            of: image, to: destination.appendingPathComponent(name + ".png"), format: .RGBA8,
            colorSpace: color)
    }
}
