import AppKit

extension Proof {
    func checkControlFeedback() throws {
        for _ in 0..<2 {
            let scheme = scene.light == 0 ? "dark" : "light"
            try checkButtonFeedback(scheme)
            try checkSelectionFeedback(scheme)
            try checkPressableFeedback(scheme)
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
        let crop = toggle.bounds.insetBy(dx: -5, dy: -5)
        try move(to: CGPoint(x: toggle.bounds.midX, y: toggle.bounds.minY - 10))
        let on = try controlFrame("switch-on-\(scheme)", crop)
        view.focus(toggle)
        try key("@tab")
        try key("@back")
        guard scene.focusRing == toggle.id, let element = view.elements[toggle.id],
            element.accessibilityRole() == .checkBox, element.accessibilityValue() as? Int == 1
        else { throw GalleryError.failed("Switch focus and AX value") }
        try key("@space")
        _ = try controlFrame(nil, crop, animate: true)
        let renderer = view.renderer
        guard renderer.controlAnimating, element.accessibilityValue() as? Int == 0 else {
            throw GalleryError.failed("Switch selection transition")
        }
        renderer.advanceControls(by: 0.12)
        let moving = try controlFrame("switch-moving-\(scheme)", crop, animate: true)
        renderer.advanceControls(by: 0.18)
        let off = try controlFrame("switch-off-\(scheme)", crop, animate: true)
        guard moving != off, moving != on, off != on, !renderer.controlAnimating,
            element.accessibilityPerformPress(), try find(toggle.title).selected == 1
        else { throw GalleryError.failed("Switch Metal thumb or AX press") }

        try open("Icon buttons", "Formatting")
        let bold = try find("Bold")
        try click(bold)
        guard try find("Bold").selected != 0, let toggleElement = view.elements[bold.id],
            toggleElement.accessibilityValue() as? Int == 1, toggleElement.accessibilityPerformPress(),
            try find("Bold").selected == 0
        else { throw GalleryError.failed("Formatting toggle selection") }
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
        guard rest != hover, hover != down, rest == cancelled, scene.state.trigger == 0,
            !view.renderer.controlAnimating, let link = view.elements[device.id], link.accessibilityRole() == .link,
            link.accessibilityPerformPress(), scene.state.trigger == 1
        else { throw GalleryError.failed("PressableFeedback highlight, cancellation or AX") }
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
