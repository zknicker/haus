import AppKit
import MetalKit

@MainActor final class GalleryView: MTKView, MTKViewDelegate {
    let scene: Scene
    let renderer: Renderer
    private var display: CADisplayLink?
    private var previous = CACurrentMediaTime()
    private var elapsed: Float = 0
    private var tracking: NSTrackingArea?
    private var capture: Command?
    private var anchor: CGPoint = .zero
    private var wheel: CGFloat = 0
    var readable: [String: NSScrollView] = [:]
    let finder = Field(finder: true)
    let field = Field(finder: false)
    let datePicker = NSDatePicker()
    var clipboard = NSPasteboard.general
    var returnFocus: [(id: String, panel: Int32)] = []
    var elements: [String: AccessibleControl] = [:]
    var axGeneration = -1
    var announcedFocus: String?

    init(_ scene: Scene, _ renderer: Renderer) {
        self.renderer = renderer
        self.scene = scene
        super.init(frame: CGRect(origin: .zero, size: scene.size), device: renderer.device)
        delegate = self
        colorspace = Renderer.colorSpace
        isPaused = true
        wantsLayer = true
        installFields()
        scene.changed = { [weak self] in self?.refresh() }
        NSWorkspace.shared.notificationCenter.addObserver(
            self, selector: #selector(preferencesChanged),
            name: NSWorkspace.accessibilityDisplayOptionsDidChangeNotification, object: nil)
        refresh()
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

    @objc private func preferencesChanged() {
        applyMotionPreference(NSWorkspace.shared.accessibilityDisplayShouldReduceMotion)
    }

    func applyMotionPreference(_ reduce: Bool) {
        renderer.finishDisclosure()
        if reduce && scene.state.paused == 0 {
            scene.send(.pause)
        } else {
            refresh()
        }
    }

    func refresh() {
        alignFields()
        installToolTips()
        window?.invalidateCursorRects(for: self)
        renderer.invalidate()
        if display?.isPaused == true { previous = CACurrentMediaTime() }
        display?.isPaused =
            !(scene.animated || renderer.revealing) || window?.occlusionState.contains(.visible) != true
        display?.preferredFrameRateRange = CAFrameRateRange(minimum: 24, maximum: 120, preferred: 60)
        if window?.isVisible == true { draw() }
        updateAccessibility()
    }

    @objc private func tick() {
        let now = CACurrentMediaTime()
        let delta = Float(now - previous) * [0.5, 1, 2][Int(scene.state.speed)]
        elapsed += min(0.1, delta)
        renderer.advanceDisclosure(by: delta)
        if !scene.animated && !renderer.revealing { display?.isPaused = true }
        previous = now
        draw()
    }

    func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {
        if bounds.width >= 1080 && bounds.height >= 700 {
            renderer.finishDisclosure()
            scene.resize(bounds.size)
            refresh()
        }
    }

    func draw(in view: MTKView) {
        guard currentRenderPassDescriptor != nil, let drawable = currentDrawable else { return }
        _ = renderer.draw(scene, time: elapsed, target: drawable.texture, drawable: drawable)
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

    func control(at point: CGPoint) -> Command? { renderer.hit(point, in: scene) }

    override func resetCursorRects() {
        super.resetCursorRects()
        for item in scene.controls {
            if item.semanticRole == .splitter { addCursorRect(item.bounds, cursor: .resizeLeftRight) }
            if item.semanticRole == .movable { addCursorRect(item.bounds, cursor: .openHand) }
        }
    }

    override func mouseMoved(with event: NSEvent) {
        let p = point(event)
        let item = control(at: p)
        let changed = scene.items.contains {
            $0.type == .reveal && ($0.bounds.contains(p) != (scene.pointer.map($0.bounds.contains) == true))
        }
        scene.pointer = p
        guard changed || item?.id != scene.hover else { return }
        scene.hover = item?.id
        preview(item)
        if window?.isVisible == true { draw() }
    }
    func preview(_ control: Command?) {
        let new: Int32 = control?.action == .peek ? control!.value : 0
        if scene.state.preview != new { scene.send(.preview, new) }
    }

    override func mouseExited(with event: NSEvent) {
        scene.hover = nil
        scene.pointer = nil
        preview(scene.focused)
        if window?.isVisible == true { draw() }
    }
    override func mouseDown(with event: NSEvent) {
        let p = point(event)
        scene.keyboardNavigation = false
        scene.pointer = p
        if event.modifierFlags.contains(.control) {
            if let item = control(at: p) { showMenu(for: item, at: p) }
            return
        }
        window?.makeFirstResponder(self)
        if scene.state.sorting.lifted >= 0 { finishMove(cancel: true) }
        anchor = p
        capture = control(at: p)
        if capture == nil && scene.modal {
            if !scene.accessibleItems.contains(where: { $0.type == .card && $0.bounds.contains(p) }) {
                dismissAll()
            } else {
                focus(scene.focused)
            }
            return
        }
        scene.pressed = capture?.id
        scene.focus = nil
        if let capture, capture.adjustable {
            scene.focus = capture.id
            scene.drag(capture, to: p)
        } else if window?.isVisible == true {
            draw()
        }
    }
    override func rightMouseDown(with event: NSEvent) {
        let p = point(event)
        if let control = control(at: p), openContext(control, at: p) { return }
        super.rightMouseDown(with: event)
    }

    override func mouseDragged(with event: NSEvent) {
        guard let capture else { return }
        if capture.semanticRole == .movable {
            let p = point(event)
            if scene.state.sorting.lifted < 0 && abs(p.y - anchor.y) >= 4 { lift(capture) }
            if scene.state.sorting.lifted >= 0,
                let next = scene.controls.first(where: {
                    $0.semanticRole == .movable && $0.bounds.insetBy(dx: 0, dy: -2).contains(p)
                }),
                next.value != capture.value
            {
                scene.send(.move, next.value)
            }
        } else if capture.adjustable {
            scene.drag(capture, to: point(event))
        } else {
            scene.pressed = self.control(at: point(event))?.id == capture.id ? capture.id : nil
            if window?.isVisible == true { draw() }
        }
    }
    override func mouseUp(with event: NSEvent) {
        let control = capture
        capture = nil
        scene.pressed = nil
        if scene.state.sorting.lifted >= 0 {
            finishMove(cancel: !bounds.contains(point(event)))
        } else if let control, !control.adjustable, self.control(at: point(event))?.id == control.id {
            if scene.controls.contains(where: { $0.id == control.id }) {
                activate(control)
                if control.action == .open { focus(nil) }
            }
        } else if window?.isVisible == true {
            draw()
        }
    }

    override func scrollWheel(with event: NSEvent) {
        guard point(event).x < 208 && !scene.modal else {
            super.scrollWheel(with: event)
            return
        }
        wheel -= event.scrollingDeltaY * (event.hasPreciseScrollingDeltas ? 1 : 33)
        let rows = Int(wheel / 33)
        wheel -= CGFloat(rows * 33)
        if rows != 0 { scene.scroll(rows) }
    }
}
