import AppKit
import MetalKit

extension GalleryView {
    var motionAllowed: Bool {
        scene.motionEnabled && window?.occlusionState.contains(.visible) == true
    }

    func scheduleFrame() {
        let active = motionAllowed && (scene.animated || renderer.revealing || renderer.controlAnimating)
        if active && display?.isPaused == true { previous = CACurrentMediaTime() }
        display?.isPaused = !active
    }

    @objc func tick() {
        let now = CACurrentMediaTime()
        let delta = min(0.1, Float(now - previous)) * [0.5, 1, 2][Int(scene.state.speed)]
        previous = now
        elapsed += delta
        renderer.advanceDisclosure(by: delta)
        renderer.advanceControls(by: delta)
        draw()
        scheduleFrame()
    }

    func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {
        if bounds.width >= 1080 && bounds.height >= 700 {
            renderer.finishDisclosure()
            renderer.finishControlMotion()
            scene.resize(bounds.size)
            refresh()
        }
    }

    func draw(in view: MTKView) {
        guard currentRenderPassDescriptor != nil, let drawable = currentDrawable else { return }
        _ = renderer.draw(scene, time: elapsed, target: drawable.texture, drawable: drawable,
                          animateControls: motionAllowed)
        scheduleFrame()
    }
}
