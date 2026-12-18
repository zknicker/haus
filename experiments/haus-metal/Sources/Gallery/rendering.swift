import AppKit
import MetalKit

extension GalleryView {
    var motionAllowed: Bool {
        scene.motionEnabled && window?.occlusionState.contains(.visible) == true
    }

    func applyMotionPreference(_ reduce: Bool) {
        if reduce {
            renderer.finishDisclosure()
            advanceComposer(by: ComposerMotion.duration)
            renderer.finishControlMotion()
            copyButton.advance(by: 1)
            liveConversation?.actions.copyButton.advance(by: 1)
            activeMenu?.surface.layer?.removeAllAnimations()
        }
        scene.setReduceMotion(reduce)
    }

    func scheduleFrame() {
        let liveCopy = liveConversation?.actions.copyButton
        let active = motionAllowed && (copyButton.animating || liveCopy?.animating == true || liveConversation?.moving.isEmpty == false || stickers.values.contains(where: \.animating) || scene.animated || renderer.revealing || renderer.controlAnimating || renderer.composer.active)
        if active && display?.isPaused == true { previous = CACurrentMediaTime() }
        display?.isPaused = !active
    }

    @objc func tick() {
        let now = CACurrentMediaTime()
        let delta = min(0.1, Float(now - previous)) * [0.5, 1, 2][Int(scene.state.speed)]
        previous = now
        elapsed += delta
        renderer.advanceDisclosure(by: delta)
        for face in stickers.values { face.advance(by: CGFloat(delta)) }
        copyButton.advance(by: CGFloat(delta))
        liveConversation?.actions.copyButton.advance(by: CGFloat(delta))
        liveConversation?.advanceStickers(by: CGFloat(delta))
        renderer.advanceControls(by: delta)
        advanceComposer(by: delta)
        draw()
        scheduleFrame()
    }

    func advanceComposer(by delta: Float) {
        guard renderer.composer.active else { return }
        scene.projectComposer(renderer.composer, advance: delta)
        if liveConversation != nil { alignConversation() }
        renderer.composer.forEachTarget(in: scene.items) { target in
            if target.semanticRole == .editor {
                field.editor.positionMessage(
                    in: field, at: target.bounds, fitting: CGFloat(scene.state.editor_height), force: false)
            } else if let window {
                elements[target.id]?.setAccessibilityFrame(window.convertToScreen(convert(target.bounds, to: nil)))
            }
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
        updateStickerFocus()
        _ = renderer.draw(scene, time: elapsed, target: drawable.texture, drawable: drawable,
                          animateControls: motionAllowed)
        scheduleFrame()
    }
}
