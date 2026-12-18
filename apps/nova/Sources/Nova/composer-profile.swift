import AppKit
import HausKit
import Metal

extension Parity {
    // Measure offscreen work separately from the PNG captures. These samples describe
    // this run, not display latency or a pass/fail budget for other Macs.
    static func profileComposer(_ surface: Surface, output: URL) async throws {
        let editor = surface.editor
        let size = surface.bounds.size
        let renderer = surface.renderer
        func target() throws -> MTLTexture {
            let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .bgra8Unorm,
                width: Int(surface.bounds.width * 2), height: Int(size.height * 2), mipmapped: false)
            d.usage = .renderTarget
            guard let texture = renderer.device.makeTexture(descriptor: d) else { throw RendererError.capture }
            return texture
        }
        let texture = try target()
        var samples: [String: [Double]] = [:]
        func sample(_ name: String, _ start: Double) {
            samples[name, default: []].append((CACurrentMediaTime() - start) * 1000)
        }
        editor.insertText("Draft ", replacementRange: editor.selectedRange())
        for character in "How are the updates to the new project coming along?" {
            let start = CACurrentMediaTime()
            editor.insertText(String(character), replacementRange: editor.selectedRange())
            sample("insertTextMs", start)
        }
        guard surface.client.draft.text == editor.string, surface.scene.editorHeight == 0 else {
            throw Failure(reason: "Expected one line of draft text before profiling expansion")
        }
        var buffers: [MTLCommandBuffer] = []
        for expand in [true, false] {
            let start = CACurrentMediaTime()
            if expand { try chatKey(editor, 36, flags: .shift) } else { editor.deleteBackward(nil) }
            sample("lineChangeMs", start)
            guard renderer.composer.active else { throw Failure(reason: "No composer motion to profile") }
            while renderer.composer.active && buffers.count < 90 {
                let frame = CACurrentMediaTime()
                surface.advanceComposer(by: 1 / 120)
                buffers.append(renderer.draw(surface.scene, time: surface.time, target: texture))
                sample("frameSubmitMs", frame)
            }
            guard !renderer.composer.active else { throw Failure(reason: "Composer motion did not settle") }
        }
        try await wait("Metal motion completion") { buffers.last?.status == .completed || buffers.last?.status == .error }
        guard buffers.allSatisfy({ $0.status == .completed }) else { throw RendererError.capture }
        samples["frameGpuMs"] = buffers.map { ($0.gpuEndTime - $0.gpuStartTime) * 1000 }

        for delta in (0..<16).reversed() {
            let start = CACurrentMediaTime()
            surface.setFrameSize(CGSize(width: size.width - CGFloat(delta) * 8, height: size.height))
            if surface.scene.size != surface.bounds.size { surface.refresh() }
            sample("resizeLayoutMs", start)
            let output = try target()
            let encode = CACurrentMediaTime()
            let command = renderer.draw(surface.scene, time: surface.time, target: output)
            sample("resizeRenderMs", encode)
            sample("resizeSubmitMs", start)
            try await wait("Metal resize completion") { command.status == .completed || command.status == .error }
            guard command.status == .completed else { throw RendererError.capture }
        }
        surface.manualComposerMotion = false
        surface.updateMotion()
        let idle = surface.submissions
        try await Task.sleep(for: .milliseconds(500))
        samples["hiddenIdleSubmissions"] = [Double(surface.submissions - idle)]
        guard surface.isPaused, surface.submissions == 0 else {
            throw Failure(reason: "A hidden window submitted frames to the display")
        }
        try JSONEncoder().encode(samples).write(to: output.appendingPathComponent("nova-profile.json"))
    }
}
