import AppKit

extension Proof {
    func checkControlFeedback() throws {
        for _ in 0..<2 {
            let scheme = scene.light == 0 ? "dark" : "light"
            try checkButtonFeedback(scheme)
            try checkSelectionFeedback(scheme)
            try checkPressableFeedback(scheme)
            try checkSplitButton()
            scene.send(.theme)
        }
        print("Controls passed hover, press, drag cancellation and return, keyboard focus, disabled input and AX")
    }

    private func checkButtonFeedback(_ scheme: String) throws {
        try open("Buttons", "Primary")
        let button = try find("Continue")
        let center = center(of: button)
        let outside = CGPoint(x: center.x, y: button.bounds.minY - 12)
        let crop = button.bounds.insetBy(dx: -5, dy: -5)
        let renderer = view.renderer
        try move(to: outside)
        let rest = try controlFrame("button-rest-\(scheme)", crop)
        try move(to: center)
        let hover = try controlFrame("button-hover-\(scheme)", crop)
        guard scene.hover == button.id, hover != rest else { throw GalleryError.failed("Button hover") }

        try down(at: center)
        _ = try controlFrame(nil, crop, animate: true)
        guard renderer.controlAnimating, scene.pressed == button.id, scene.focusRing == nil,
            scene.state.trigger == 0
        else { throw GalleryError.failed("Button hold") }
        renderer.advanceControls(by: 0.10)
        let moving = try controlFrame("button-moving-\(scheme)", crop, animate: true)
        renderer.advanceControls(by: 0.15)
        let pressed = try controlFrame("button-pressed-\(scheme)", crop, animate: true)
        guard !renderer.controlAnimating, moving != hover, moving != pressed, pressed != hover else {
            throw GalleryError.failed("Button Metal press transition")
        }
        try drag(to: outside)
        try up(at: outside)
        let released = try controlFrame(nil, crop)
        guard scene.pressed == nil, scene.hover == nil, scene.state.trigger == 0, released == rest else {
            throw GalleryError.failed("Button release outside")
        }

        try down(at: center)
        let reduced = try controlFrame("button-reduced-\(scheme)", crop)
        guard !renderer.controlAnimating, reduced == pressed else { throw GalleryError.failed("Reduced motion press") }
        try up(at: outside)

        try down(at: center)
        try drag(to: outside)
        guard scene.pressed == nil else { throw GalleryError.failed("Button drag out") }
        try drag(to: center)
        guard scene.pressed == button.id else { throw GalleryError.failed("Button drag back") }
        try up(at: center)
        let done = try find("Done")
        guard button.controlID == done.controlID, view.elements[button.id]?.accessibilityLabel() == done.title
        else { throw GalleryError.failed("Changing Continue to Done lost its identity or accessible label") }
        guard scene.focusRing == nil else { throw GalleryError.failed("Pointer focus drew a focus ring") }
        view.focus(done)
        try key("@tab")
        try key("@back")
        guard scene.focusRing == done.id else { throw GalleryError.failed("Keyboard focus lost button") }
        let focusCrop = done.bounds.insetBy(dx: -5, dy: -5)
        let focused = try controlFrame("button-focus-\(scheme)", focusCrop)
        scene.keyboardNavigation = false
        let unfocused = try controlFrame(nil, focusCrop)
        guard focused != unfocused else { throw GalleryError.failed("Button focus ring was not drawn") }
        scene.keyboardNavigation = true
        try space(.keyDown)
        try space(.keyDown, repeated: true)
        guard scene.state.trigger == 1, scene.pressed == done.id, scene.focusRing == done.id else {
            throw GalleryError.failed("Keyboard hold or repeat dispatched early")
        }
        try space(.keyUp)
        guard scene.state.trigger == 0, scene.pressed == nil else {
            throw GalleryError.failed("Keyboard Space did not activate exactly once on release")
        }
        try space(.keyDown)
        try key("@escape")
        try space(.keyUp)
        guard scene.state.trigger == 0, scene.pressed == nil, scene.focusRing == done.id else {
            throw GalleryError.failed("Escape did not cancel a held keyboard press")
        }

        try click(find("Enabled"))
        guard let disabled = view.elements[button.id], disabled.accessibilityRole() == .button,
            !disabled.isAccessibilityEnabled(), !disabled.accessibilityPerformPress(), view.control(at: center) == nil
        else { throw GalleryError.failed("Disabled accessibility or hit testing") }
        try move(to: center)
        try down(at: center)
        try up(at: center)
        let disabledFrame = try controlFrame("button-disabled-\(scheme)", crop)
        guard disabledFrame != rest, scene.hover == nil, scene.pressed == nil, scene.state.trigger == 0 else {
            throw GalleryError.failed("Disabled button appearance or pointer activation")
        }
    }

    private func checkSelectionFeedback(_ scheme: String) throws {
        try open("Selection", "Switch")
        let toggle = try find("Notify when needed")
        let native = try nativeToggle(toggle)
        let center = center(of: toggle)
        let outside = CGPoint(x: center.x, y: toggle.bounds.minY - 10)
        let crop = toggle.bounds.insetBy(dx: -5, dy: -5)
        let renderer = view.renderer
        try move(to: outside)
        let on = try controlFrame("switch-on-\(scheme)", crop)
        guard view.hitTest(view.convert(center, to: view.superview)) === native, let cell = native.cell,
            cell.accessibilityRole() == .checkBox, cell.accessibilityLabel() == toggle.title,
            cell.accessibilityValue() as? Int == 1, cell.isAccessibilityEnabled(),
            view.accessibilityChildren()?.filter({ ($0 as AnyObject) === cell }).count == 1
        else { throw GalleryError.failed("Switch native hit testing or its one accessibility cell") }

        // AppKit tracking cannot be observed mid-click offscreen, so highlight the real button.
        try crossing(native, entered: true)
        native.highlight(true)
        guard scene.hover == toggle.id, scene.pressed == toggle.id else { throw GalleryError.failed("Switch hover") }
        _ = try controlFrame("switch-press-\(scheme)", crop)
        native.highlight(false)
        try crossing(native, entered: false)
        guard scene.hover == nil, scene.pressed == nil else { throw GalleryError.failed("Switch hover release") }
        _ = try controlFrame(nil, crop, animate: true)
        renderer.advanceControls(by: 0.30)

        try clickNative(toggle, at: center, releasingAt: outside)
        _ = try controlFrame(nil, crop, animate: true)
        guard try find(toggle.title).selected == 1, cell.accessibilityValue() as? Int == 1, scene.pressed == nil,
            !renderer.controlAnimating
        else { throw GalleryError.failed("Switch drag-out did not cancel") }
        try clickNative(toggle, at: center)
        _ = try controlFrame(nil, crop, animate: true)
        guard try find(toggle.title).selected == 0, cell.accessibilityValue() as? Int == 0,
            renderer.controlAnimating, view.nativeToggles[toggle.id] === native
        else { throw GalleryError.failed("Switch click did not run once with its motion") }
        renderer.advanceControls(by: 0.30)
        try clickNative(toggle, at: center)
        renderer.advanceControls(by: 0.30)
        guard try find(toggle.title).selected == 1, cell.accessibilityValue() as? Int == 1 else {
            throw GalleryError.failed("Switch click did not restore its value")
        }

        view.focus(toggle)
        try key("@tab")
        try key("@back")
        guard scene.focusRing == toggle.id, view.window?.firstResponder === native else {
            throw GalleryError.failed("Switch Tab round trip lost its responder")
        }
        try key("@enter")
        _ = try controlFrame(nil, crop, animate: true)
        guard try find(toggle.title).selected == 0, cell.accessibilityValue() as? Int == 0,
            view.window?.firstResponder === native
        else { throw GalleryError.failed("Switch Return did not toggle once") }
        renderer.advanceControls(by: 0.30)
        try key("@enter")
        _ = try controlFrame(nil, crop, animate: true)
        renderer.advanceControls(by: 0.30)
        guard try find(toggle.title).selected == 1, cell.accessibilityValue() as? Int == 1 else {
            throw GalleryError.failed("Switch Return did not restore once")
        }
        try key("@space")
        _ = try controlFrame(nil, crop, animate: true)
        guard renderer.controlAnimating, cell.accessibilityValue() as? Int == 0,
            view.window?.firstResponder === native, scene.focusRing == toggle.id
        else { throw GalleryError.failed("Switch Space on the same responder") }
        renderer.advanceControls(by: 0.12)
        let moving = try controlFrame("switch-moving-\(scheme)", crop, animate: true)
        renderer.advanceControls(by: 0.18)
        let off = try controlFrame("switch-off-\(scheme)", crop, animate: true)
        guard moving != off, moving != on, off != on, !renderer.controlAnimating,
            cell.accessibilityPerformPress(), try find(toggle.title).selected == 1
        else { throw GalleryError.failed("Switch Metal thumb or AX press") }

        try open("Icon buttons", "Formatting")
        let bold = try find("Bold")
        let boldNative = try nativeToggle(bold)
        guard view.elements[bold.id] == nil, boldNative.isEnabled else {
            throw GalleryError.failed("Formatting is not one native toggle")
        }
        try clickNative(bold, at: CGPoint(x: bold.bounds.midX, y: bold.bounds.midY))
        guard try find("Bold").selected != 0, let toggleElement = try axElement(bold),
            toggleElement.accessibilityValue() as? Int == 1, toggleElement.accessibilityPerformPress(),
            try find("Bold").selected == 0, try nativeToggle(find("Bold")) === boldNative
        else { throw GalleryError.failed("Formatting toggle selection") }
        view.focus(try find("Italic"))
        try key("@space")
        guard try find("Italic").selected != 0, view.window?.firstResponder === (try nativeToggle(find("Italic")))
        else { throw GalleryError.failed("Formatting Space did not toggle once") }
        try press("Enabled")
        guard let boldCell = boldNative.cell, !boldNative.isEnabled, !boldCell.isAccessibilityEnabled(),
            !boldCell.accessibilityPerformPress(), boldNative === view.nativeToggles[bold.id]
        else { throw GalleryError.failed("Disabled Formatting toggle stayed active") }
    }

    private func checkPressableFeedback(_ scheme: String) throws {
        try open("Icon buttons", "Device")
        let device = try find("Studio Mac")
        let center = center(of: device)
        let outside = CGPoint(x: center.x, y: device.bounds.maxY + 10)
        let crop = device.bounds.insetBy(dx: -4, dy: -4)
        try move(to: outside)
        let rest = try controlFrame("device-rest-\(scheme)", crop, animate: true)
        try move(to: center)
        let hover = try controlFrame("device-hover-\(scheme)", crop, animate: true)
        try down(at: center)
        let down = try controlFrame("device-pressed-\(scheme)", crop, animate: true)
        try drag(to: outside)
        try up(at: outside)
        let cancelled = try controlFrame(nil, crop, animate: true)
        guard rest != hover, hover != down, rest == cancelled, scene.state.trigger == 0 else {
            throw GalleryError.failed("Device hover, press or drag cancellation")
        }
        guard !view.renderer.controlAnimating else { throw GalleryError.failed("Unfinished animation on Device") }
        guard let link = view.elements[device.id], link.accessibilityRole() == .link,
            link.accessibilityPerformPress(), scene.state.trigger == 1
        else { throw GalleryError.failed("Device accessibility activation") }
    }

    private func controlFrame(_ name: String?, _ crop: CGRect, animate: Bool = false) throws -> Data {
        let png = try view.renderer.snapshot(scene, time: 1.25, crop: crop, animateControls: animate)
        if let name { try png.write(to: destination.appendingPathComponent(name + ".png")) }
        return png
    }

    private func center(of item: Command) -> CGPoint { CGPoint(x: item.bounds.midX, y: item.bounds.midY) }
    private func move(to point: CGPoint) throws {
        view.mouseMoved(with: try pointer(.mouseMoved, at: view.convert(point, to: nil)))
    }
    private func down(at point: CGPoint) throws {
        view.mouseDown(with: try pointer(.leftMouseDown, at: view.convert(point, to: nil)))
    }
    private func drag(to point: CGPoint) throws {
        view.mouseDragged(with: try pointer(.leftMouseDragged, at: view.convert(point, to: nil)))
    }
    private func up(at point: CGPoint) throws {
        view.mouseUp(with: try pointer(.leftMouseUp, at: view.convert(point, to: nil)))
    }

    private func space(_ type: NSEvent.EventType, repeated: Bool = false) throws {
        guard let window = view.window, let responder = window.firstResponder,
            let event = NSEvent.keyEvent(with: type, location: .zero, modifierFlags: [], timestamp: 0,
                windowNumber: window.windowNumber, context: nil, characters: " ", charactersIgnoringModifiers: " ",
                isARepeat: repeated, keyCode: 49)
        else { throw GalleryError.failed("Space event") }
        if type == .keyDown { responder.keyDown(with: event) } else { responder.keyUp(with: event) }
    }
}
