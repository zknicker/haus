import AppKit
import MetalKit

@MainActor final class GalleryView: MTKView, MTKViewDelegate {
    let scene: Scene
    let renderer: Renderer
    var display: CADisplayLink?
    var previous = CACurrentMediaTime()
    var elapsed: Float = 0
    private var tracking: NSTrackingArea?
    private var capture: Command?
    var keyPress: (id: String, key: UInt16)?
    private var anchor: CGPoint = .zero, wheel: CGFloat = 0
    var activeMenu: GalleryMenu?
    var stickers: [String: KitSticker] = [:]
    var stickerGeneration = -1, lastReactions: UInt64 = 0
    var reviewStamps = false
    let tooltip = GalleryTooltip()
    var referenceDelay: Timer?
    var readable: [String: NSScrollView] = [:]
    var liveConversation: GalleryConversation?
    let finder = Field(finder: true)
    let field = Field(finder: false)
    let browserAddress = GalleryBrowserAddress()
    var paneSplitter: KitPaneSplitter?
    let formNote = Field(finder: false, local: true)
    let datePicker = NSDatePicker()
    var nativePickers: [String: KitPicker] = [:]
    var pickerGeneration = -1
    var nativeToggles: [String: KitToggle] = [:]
    var toggleGeneration = -1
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
        renderer.finishControlMotion()
        guard window != nil else { return }
        let link = displayLink(target: self, selector: #selector(tick))
        link.isPaused = true
        let refreshRate = Float(window?.screen?.maximumFramesPerSecond ?? 60)
        link.preferredFrameRateRange = CAFrameRateRange(minimum: min(24, refreshRate), maximum: refreshRate, preferred: refreshRate)
        link.add(to: .main, forMode: .common)
        display = link
        refresh()
    }

    @objc private func preferencesChanged() {
        applyMotionPreference(NSWorkspace.shared.accessibilityDisplayShouldReduceMotion)
    }

    func applyMotionPreference(_ reduce: Bool) {
        if reduce {
            renderer.finishDisclosure()
            advanceComposer(by: ComposerMotion.duration)
            renderer.finishControlMotion()
            activeMenu?.surface.layer?.removeAllAnimations()
        }
        scene.setReduceMotion(reduce)
    }

    func refresh() {
        if scene.generation != axGeneration { renderer.controls.reset() }
        alignFields()
        alignNativePickers()
        alignNativeToggles()
        alignStickers()
        alignConversation()
        placeMenu()
        tooltip.dismiss()
        window?.invalidateCursorRects(for: self)
        renderer.invalidate()
        if !motionAllowed { renderer.finishControlMotion() }
        if window?.isVisible == true { draw() }
        scheduleFrame()
        updateAccessibility()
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

    override func hitTest(_ point: NSPoint) -> NSView? {
        let local = convert(point, from: superview)
        if let menu = activeMenu, bounds.contains(local) { return menu.surface.hitTest(local) ?? self }
        let hit = super.hitTest(point)
        // A switch must not steal a click that renderer.hit gives to another topmost control.
        guard let toggle = hit as? KitToggle, let top = control(at: local) else { return hit }
        return nativeToggles[top.id] === toggle ? hit : self
    }
    override func mouseMoved(with event: NSEvent) {
        let p = point(event)
        liveConversation?.actions.pointerLeft(at: event.locationInWindow)
        if let menu = activeMenu {
            menu.list.pointer(event)
            return
        }
        let item = control(at: p)
        if item?.isSticker != true { showTooltip(for: item ?? scene.portrait(at: p), input: .pointer) }
        let changed = scene.items.contains {
            $0.type == .reveal && ($0.bounds.contains(p) != (scene.pointer.map($0.bounds.contains) == true))
        }
        scene.pointer = p
        guard changed || item?.id != scene.hover || scene.state.preview < 0 else { return }
        scene.hover = item?.id
        let fallback = stickerUnderPointer(p) ?? (scene.keyboardNavigation ? scene.focused : nil)
        if item?.isReference == true { hoverReference() }
        else { preview(item?.action == .peek || item?.isSticker == true ? item : fallback) }
        if let item, item.isSticker { showTooltip(for: liveControl(item), input: .pointer) }
        if window?.isVisible == true { draw() }
    }

    override func mouseExited(with event: NSEvent) {
        activeMenu?.list.pointer(event)
        hideTooltip()
        scene.hover = nil
        scene.pointer = nil
        preview(scene.keyboardNavigation ? scene.focused : nil)
        if window?.isVisible == true { draw() }
    }
    override func mouseDown(with event: NSEvent) {
        let p = point(event)
        cancelPress()
        scene.keyboardNavigation = false
        hideTooltip()
        if let menu = activeMenu {
            menu.list.pointer(event)
            return
        }
        if browserAddress.pointerDown(at: p, in: self) { return }
        scene.pointer = p
        if event.modifierFlags.contains(.control) {
            if let item = control(at: p) { showContextMenu(for: item, at: p) }
            return
        }
        let keepsFocus = control(at: p)?.dismissesFeedbackToast == true
        if !keepsFocus { window?.makeFirstResponder(self) }
        if scene.boardDragging {
            finishBoardMove(to: scene.boardLane(at: p))
            return
        }
        if scene.state.sorting.lifted >= 0 { finishMove(cancel: true) }
        anchor = p
        capture = control(at: p)
        if capture?.isPaneSplitter == true || capture?.action == .nativePicker
            || capture?.isNativeToggle == true { capture = nil }
        scene.hover = capture?.id
        if capture == nil && scene.modal {
            if !scene.accessibleItems.contains(where: { $0.type == .card && $0.bounds.contains(p) }) {
                dismissAll()
            } else {
                focus(scene.focused)
            }
            return
        }
        scene.pressed = capture?.id
        if !keepsFocus { scene.focus = nil }
        if let capture, capture.adjustable {
            scene.focus = capture.id
            scene.drag(capture, to: p)
        } else if window?.isVisible == true {
            draw()
        }
    }
    override func rightMouseDown(with event: NSEvent) {
        hideTooltip()
        if activeMenu != nil {
            closeMenu()
            return
        }
        let p = point(event)
        if let control = control(at: p), control.action == .menu {
            scene.keyboardNavigation = false
            openMenu(control)
            return
        }
        if let control = control(at: p), openContext(control, at: p) { return }
        super.rightMouseDown(with: event)
    }

    override func mouseDragged(with event: NSEvent) {
        if let menu = activeMenu {
            menu.list.pointer(event)
            return
        }
        guard let capture else { return }
        if capture.isBoardDragSource {
            let p = point(event)
            if !scene.boardDragging && hypot(p.x - anchor.x, p.y - anchor.y) >= 4 {
                beginBoardMove(capture, selectsDestination: false)
            }
            if scene.boardDragging { previewBoardLane(scene.boardLane(at: p)) }
        } else if capture.semanticRole == .movable {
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
            scene.hover = self.control(at: point(event))?.id
            scene.pressed = scene.hover == capture.id ? capture.id : nil
            if window?.isVisible == true { draw() }
        }
    }
    override func mouseUp(with event: NSEvent) {
        if browserAddress.pointerUp(at: point(event), in: self) { return }
        if let menu = activeMenu {
            menu.list.pointer(event)
            return
        }
        let control = capture
        capture = nil
        scene.hover = self.control(at: point(event))?.id
        scene.pressed = nil
        if scene.boardDragging {
            finishBoardMove(to: scene.boardLane(at: point(event)))
        } else if scene.state.sorting.lifted >= 0 {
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

    func clearBoardCapture() {
        if capture?.isBoardDragSource == true { capture = nil }
        scene.pressed = nil
    }

    override func scrollWheel(with event: NSEvent) {
        hideTooltip()
        if let menu = activeMenu {
            menu.list.pointer(event)
            return
        }
        let location = point(event)
        if let strip = scene.mediaStrip, strip.bounds.contains(location) {
            if event.phase == .began { wheel = 0 }
            let delta = event.modifierFlags.contains(.shift) && event.scrollingDeltaX == 0
                ? event.scrollingDeltaY : event.scrollingDeltaX
            wheel -= delta * (event.hasPreciseScrollingDeltas ? 1 : 33)
            let step = Int(wheel / 33)
            wheel -= CGFloat(step * 33)
            if step != 0 { scrollMedia(at: location, by: Int32(clamping: step)) }
            return
        }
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
