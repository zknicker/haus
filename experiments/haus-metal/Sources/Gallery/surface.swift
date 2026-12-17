import AppKit
import MetalKit

@MainActor final class GalleryView: MTKView, MTKViewDelegate {
    let scene: Scene
    let renderer: Renderer
    private var display: CADisplayLink?
    private(set) var successfulDraws = 0
    private var previous = CACurrentMediaTime()
    private var elapsed: Float = 0
    private var tracking: NSTrackingArea?
    private var capture: Command?

    init(_ scene: Scene, _ renderer: Renderer) {
        self.renderer = renderer
        self.scene = scene
        super.init(frame: CGRect(origin: .zero, size: scene.size), device: renderer.device)
        delegate = self
        isPaused = true
        wantsLayer = true
        scene.changed = { [weak self] in self?.refresh() }
    }

    required init(coder: NSCoder) { fatalError("No storyboard") }
    override var acceptsFirstResponder: Bool { true }
    override var isFlipped: Bool { true }

    override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        display?.invalidate()
        guard window != nil else { return }
        let link = displayLink(target: self, selector: #selector(tick))
        link.add(to: .main, forMode: .common)
        display = link
        refresh()
    }

    func refresh() {
        renderer.invalidate()
        if display?.isPaused == true { previous = CACurrentMediaTime() }
        display?.isPaused = !scene.animated || window?.occlusionState.contains(.visible) != true
        display?.preferredFrameRateRange = CAFrameRateRange(minimum: 24, maximum: 120, preferred: 60)
        if window != nil { draw() }
        updateAccessibility()
    }

    @objc private func tick() {
        let now = CACurrentMediaTime()
        elapsed += Float(min(0.1, now - previous)) * [0.5, 1, 2][Int(scene.state.speed)]
        previous = now
        draw()
    }

    func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {
        if bounds.width >= 1080 && bounds.height >= 800 {
            scene.resize(bounds.size)
            refresh()
        }
    }

    func draw(in view: MTKView) {
        guard currentRenderPassDescriptor != nil, let drawable = currentDrawable else { return }
        _ = renderer.draw(scene, time: elapsed, target: drawable.texture, drawable: drawable)
        successfulDraws += 1
    }

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let tracking { removeTrackingArea(tracking) }
        let next = NSTrackingArea(
            rect: .zero, options: [.activeInKeyWindow, .mouseMoved, .mouseEnteredAndExited, .inVisibleRect],
            owner: self)
        addTrackingArea(next)
        tracking = next
    }

    private func point(_ event: NSEvent) -> CGPoint { convert(event.locationInWindow, from: nil) }

    override func mouseMoved(with event: NSEvent) {
        let id = scene.hit(point(event))?.id
        guard id != scene.hover else { return }
        scene.hover = id
        if window != nil { draw() }
    }
    override func mouseExited(with event: NSEvent) {
        scene.hover = nil
        if window != nil { draw() }
    }
    override func mouseDown(with event: NSEvent) {
        let p = point(event)
        capture = scene.hit(p)
        scene.pressed = capture?.id
        scene.focus = nil
        if let capture, capture.action == .amount {
            scene.drag(capture, to: p.x)
        } else if window != nil {
            draw()
        }
    }
    override func mouseDragged(with event: NSEvent) {
        guard let capture else { return }
        if capture.action == .amount {
            scene.drag(capture, to: point(event).x)
        } else {
            scene.pressed = capture.bounds.contains(point(event)) ? capture.id : nil
            if window != nil { draw() }
        }
    }
    override func mouseUp(with event: NSEvent) {
        let control = capture
        capture = nil
        scene.pressed = nil
        if let control, control.action != .amount, control.bounds.contains(point(event)) {
            scene.send(control)
        } else if window != nil {
            draw()
        }
    }

    override func keyDown(with event: NSEvent) {
        let focused = scene.controls.first { $0.id == scene.focus }
        switch event.keyCode {
        case 48: scene.moveFocus(backwards: event.modifierFlags.contains(.shift))
        case 53:
            scene.focus = nil
            refresh()
        case 36, 49:
            if let focused, focused.action != .amount {
                scene.send(focused)
            } else if focused == nil {
                scene.send(.pause)
            }
        case 123, 124, 125, 126:
            let step: Int32 = [124, 125].contains(event.keyCode) ? 1 : -1
            if focused?.action == .amount {
                scene.send(.amount, scene.state.amount + step * 5)
            } else {
                if let focused,
                    ![Action.open, .variant, .palette, .size, .speed, .choose].contains(focused.action)
                {
                    return
                }
                let group = scene.controls.filter { $0.action == (focused?.action ?? .variant) }
                if let i = group.firstIndex(where: {
                    $0.id == focused?.id || (focused == nil && $0.value == scene.state.variant)
                }) {
                    let next = group[(i + Int(step) + group.count) % group.count]
                    scene.send(next)
                    if focused != nil {
                        scene.focus = next.id
                        refresh()
                    }
                }
            }
        default: super.keyDown(with: event)
        }
    }
}
