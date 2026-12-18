import AppKit

extension Proof {
    func reviewControls(measure: (String, CGRect) -> Void) throws {
        func capture(_ name: String, _ bounds: CGRect, padding: CGFloat = 8) throws {
            measure(name, bounds)
            try save(name, crop: bounds.insetBy(dx: -padding, dy: -padding))
        }

        try open("Text fields", "Code")
        let field = try find("Device login code")
        try click(field)
        try insert("ab12", editor: view.field.editor)
        view.focus(nil)
        guard scene.draft == "AB12" else { throw GalleryError.failed("Device code normalization") }
        try capture("code", field.bounds, padding: 12)

        try open("Buttons", "Primary")
        let action = try find("Continue")
        try capture("button", action.bounds)
        view.focus(action)
        try key("@tab")
        try key("@back")
        guard scene.focusRing == action.id else { throw GalleryError.failed("Tab focus on Continue") }
        try capture("focus", action.bounds)
        view.focus(nil)
        try hold(action, hover: "hover", press: "press", padding: 8, capture: capture)
        guard scene.state.trigger == 0 else { throw GalleryError.failed("Drag outside should cancel") }
        try press("Enabled")
        guard let disabled = scene.items.first(where: { $0.type == .disabled && $0.title == "Continue" })
        else { throw GalleryError.failed("Disabled Continue") }
        try capture("disabled", disabled.bounds)

        try open("Selection", "Switch")
        let toggle = try find("Notify when needed")
        guard let track = scene.items.first(where: {
            $0.type == .controlAppearance && toggle.bounds.contains($0.bounds)
        }) else { throw GalleryError.failed("Switch appearance") }
        view.focus(toggle)
        try key("@tab")
        try key("@back")
        guard scene.focusRing == toggle.id, toggle.selected != 0,
            view.window?.firstResponder === (try nativeToggle(toggle))
        else { throw GalleryError.failed("Switch on") }
        try capture("switch", track.bounds)
        try key("@space")
        guard view.window?.firstResponder === (try nativeToggle(toggle)) else {
            throw GalleryError.failed("Space moved focus off the switch")
        }
        view.focus(nil)
        guard try find("Notify when needed").selected == 0 else { throw GalleryError.failed("Switch off") }
        try capture("off", track.bounds)

        try open("Icon buttons", "Device")
        try hold(find("Studio Mac"), hover: "device-hover", press: "device-press", padding: 10, capture: capture)

        try open("Usage & charts")
        func segment(_ title: String) throws -> Command {
            guard let item = scene.controls.first(where: { $0.action == .choose && $0.title == title }) else {
                throw GalleryError.failed("Missing \(title) segment")
            }
            return item
        }
        let thirty = try segment("30 days")
        guard thirty.semanticRole == .segment, thirty.selected != 0 else { throw GalleryError.failed("30 days starts selected") }
        scene.keyboardNavigation = true
        view.focus(thirty)
        try key("@left")
        var seven = try segment("7 days")
        guard scene.focused?.id == seven.id, seven.selected == 0, try segment("30 days").selected != 0 else {
            throw GalleryError.failed("Left Arrow focuses 7 days and leaves 30 days selected")
        }
        let ninety = try segment("90 days")
        func bounds() throws -> CGRect {
            try segment("7 days").bounds.union(segment("30 days").bounds).union(segment("90 days").bounds)
        }
        try capture("usage-focus", bounds())
        try key("@left")
        guard scene.focused?.id == seven.id, try segment("30 days").selected != 0 else {
            throw GalleryError.failed("A second Left Arrow stays on 7 days")
        }
        try key("@space")
        seven = try segment("7 days")
        guard seven.selected != 0, try segment("30 days").selected == 0, try segment("90 days").selected == 0,
            scene.focused?.id == seven.id, ninety.id != seven.id
        else { throw GalleryError.failed("Space commits the focused 7 days") }
        try capture("usage-segment", bounds())

        try open("Sliders & steppers", "Cell slider")
        let opacity = try find("Image opacity")
        view.focus(opacity)
        try key("@home")
        try key("@right")
        guard scene.state.amount == 1, view.elements[opacity.id]?.accessibilityValue() as? Int == 1,
            view.elements[opacity.id]?.accessibilityValueDescription() == "1%"
        else { throw GalleryError.failed("Home then Right Arrow reaches one percent") }
        try capture("opacity-slider", opacity.bounds)
    }

    private func hold(
        _ control: Command, hover hoverName: String, press: String, padding: CGFloat,
        capture: (String, CGRect, CGFloat) throws -> Void
    ) throws {
        let point = view.convert(CGPoint(x: control.bounds.midX, y: control.bounds.midY), to: nil)
        let away = view.convert(CGPoint(x: control.bounds.midX, y: control.bounds.minY - 24), to: nil)
        try hover(control)
        guard scene.hover == control.id else { throw GalleryError.failed(hoverName) }
        try capture(hoverName, control.bounds, padding)
        view.mouseDown(with: try pointer(.leftMouseDown, at: point))
        guard scene.pressed == control.id else { throw GalleryError.failed(press) }
        try capture(press, control.bounds, padding)
        view.mouseDragged(with: try pointer(.leftMouseDragged, at: away))
        view.mouseUp(with: try pointer(.leftMouseUp, at: away))
    }
}
