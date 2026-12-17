import AppKit
import MetalKit

extension GalleryView {
    var motionAllowed: Bool {
        scene.motionEnabled && window?.occlusionState.contains(.visible) == true
    }

    func scheduleFrame() {
        let active = motionAllowed && (scene.animated || renderer.revealing || renderer.controlAnimating || renderer.composer.active)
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
        advanceComposer(by: delta)
        draw()
        scheduleFrame()
    }

    func advanceComposer(by delta: Float) {
        guard renderer.composer.active else { return }
        scene.projectComposer(renderer.composer, advance: delta)
        if let window {
            for range in [renderer.composer.group, renderer.composer.replyGroup, renderer.composer.fileGroup] {
                for item in scene.items[range] where item.type == .target || item.type == .disabled {
                    elements[item.id]?.setAccessibilityFrame(window.convertToScreen(convert(item.bounds, to: nil)))
                }
            }
        }
        if let target = scene.controls.first(where: { $0.action == .edit }) {
            field.editor.positionMessage(in: field, at: target.bounds, fitting: CGFloat(scene.state.editor_height))
        }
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
