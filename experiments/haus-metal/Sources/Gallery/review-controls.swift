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
