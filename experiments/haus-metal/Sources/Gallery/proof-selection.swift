import AppKit

extension Proof {
    func checkSelection() throws {
        try open("Sliders & steppers", "Slider")
        let reasoning = try find("Reasoning")
        view.focus(reasoning)
        try key("@home")
        guard let effort = view.elements[reasoning.id],
            effort.accessibilityRole() == .slider, effort.accessibilityValue() as? Int == 0,
            effort.accessibilityValueDescription() == "Low"
        else { throw GalleryError.failed("Reasoning exposes the low endpoint by name") }
        try key("@right")
        guard effort.accessibilityValue() as? Int == 1, effort.accessibilityValueDescription() == "Medium",
            scene.items.contains(where: { $0.type == .text && $0.title == "Medium" }),
            effort.accessibilityPerformIncrement(), effort.accessibilityValueDescription() == "High",
            !effort.accessibilityPerformIncrement()
        else { throw GalleryError.failed("Reasoning advances one named effort and stops at High") }
        try save("Reasoning slider")
        let track = reasoning.bounds.insetBy(dx: 7, dy: 0)
        try drag(reasoning, to: CGPoint(x: track.minX + track.width * 0.4, y: reasoning.bounds.midY))
        guard scene.state.amount == 50, effort.accessibilityValueDescription() == "Medium" else {
            throw GalleryError.failed("Dragging Reasoning stores the canonical stop position")
        }
        try drag(reasoning, to: CGPoint(x: track.maxX, y: reasoning.bounds.midY))
        try drag(reasoning, to: CGPoint(x: track.minX + track.width * 0.4, y: reasoning.bounds.midY))
        guard scene.state.amount == 50 else { throw GalleryError.failed("Repeated drags return to a previous stop") }

        try open("Sliders & steppers", "Stepper")
        guard scene.state.step == 0, !scene.controls.contains(where: { $0.title == "Decrease" }) else {
            throw GalleryError.failed("Parallel Tasks starts with Decrease unavailable")
        }
        try press("Increase")
        view.focus(try find("Decrease"))
        try key("@space")
        guard scene.state.step == 0, scene.focused?.action == .step else {
            throw GalleryError.failed("Stepping back to the endpoint leaves keyboard focus on the stepper")
        }
        for _ in 0..<6 { try press("Increase") }
        let last = try find("Increase")
        let lastAX = try axElement(last)
        view.focus(last)
        try key("@space")
        guard scene.state.step == 7, scene.focused?.title == "Decrease",
            !scene.controls.contains(where: { $0.title == "Increase" }),
            lastAX?.accessibilityPerformPress() != true, scene.state.step == 7
        else { throw GalleryError.failed("The upper endpoint disables Increase, moves focus and rejects stale AX") }

        try open("Sliders & steppers", "Cell slider")
        let opacity = try find("Image opacity")
        let travel = opacity.bounds.insetBy(dx: 7, dy: 0)
        try drag(opacity, to: CGPoint(x: travel.minX + travel.width * 0.37, y: travel.midY))
        guard let value = view.elements[opacity.id], scene.state.amount == 37,
            value.accessibilityValue() as? Int == 37, value.accessibilityValueDescription() == "37%",
            scene.items.contains(where: { $0.type == .percent && $0.value == 37 })
        else { throw GalleryError.failed("Dragging updates the cell’s visible and accessible percentage") }
        try key("@up")
        guard scene.state.amount == 38, scene.focused?.id == opacity.id,
            value.accessibilityPerformDecrement(), scene.state.amount == 37
        else { throw GalleryError.failed("Keyboard and AX share the CellSlider’s one-percent step") }
        try key("@end")
        guard scene.state.amount == 100 else { throw GalleryError.failed("End reaches full opacity") }
        try save("Image opacity slider")
        try press("Enabled")
        guard view.control(at: CGPoint(x: opacity.bounds.midX, y: opacity.bounds.midY)) == nil,
            let disabled = view.elements[opacity.id], !disabled.isAccessibilityEnabled(),
            !disabled.accessibilityPerformDecrement(), scene.state.amount == 100
        else { throw GalleryError.failed("Disabled opacity is readable and rejects input") }

        try open("Selection", "Checkbox")
        let grotto = try find("zknicker/grotto")
        let agents = try find("zknicker/agents")
        let grottoNative = try nativeToggle(grotto)
        let agentsNative = try nativeToggle(agents)
        func checked(_ item: Command) throws -> Int? { try axElement(item)?.accessibilityValue() as? Int }
        guard let linked = scene.accessibleItems.first(where: { $0.type == .disabled && $0.title == "team/design-system" }),
            let linkedAX = try axElement(linked), linkedAX.accessibilityRole() == .checkBox,
            !linkedAX.isAccessibilityEnabled(), !linkedAX.accessibilityPerformPress(),
            view.control(at: CGPoint(x: linked.bounds.midX, y: linked.bounds.midY)) == nil
        else { throw GalleryError.failed("Already-linked checkouts remain visible and unavailable") }
        let flags = scene.state.flags
        let linkedValue = try checked(linked)
        try clickNative(linked, at: CGPoint(x: linked.bounds.midX, y: linked.bounds.midY))
        guard scene.state.flags == flags, try checked(linked) == linkedValue else {
            throw GalleryError.failed("A click changed an unavailable checkout")
        }
        try clickNative(agents, at: CGPoint(x: agents.bounds.midX, y: agents.bounds.midY), releasingAt: .zero)
        guard scene.state.flags == flags, try checked(agents) == 0, scene.pressed == nil else {
            throw GalleryError.failed("Dragging off a checkbox did not cancel it")
        }
        view.focus(grotto)
        guard view.window?.firstResponder === grottoNative else { throw GalleryError.failed("Checkbox focus owner") }
        try key("@space")
        guard view.window?.firstResponder === grottoNative, try checked(grotto) == 1, try checked(agents) == 0 else {
            throw GalleryError.failed("Space changed more than the focused checkbox")
        }
        try key("@tab")
        guard scene.focused?.id == agents.id, view.window?.firstResponder === agentsNative else {
            throw GalleryError.failed("Checkboxes have independent Tab stops")
        }
        try key("@space")
        guard try checked(grotto) == 1, try checked(agents) == 1 else {
            throw GalleryError.failed("Both checkout choices can be selected independently")
        }
        try save("Checkout checkboxes")
        try press("Allow changes")
        guard let locked = try axElement(grotto), !locked.isAccessibilityEnabled(),
            locked.accessibilityValue() as? Int == 1, !locked.accessibilityPerformPress(), !grottoNative.isEnabled
        else { throw GalleryError.failed("Locking the group retains its checked values") }
        let locks = scene.state.flags
        try clickNative(grotto, at: CGPoint(x: grotto.bounds.midX, y: grotto.bounds.midY))
        guard scene.state.flags == locks, try checked(grotto) == 1 else {
            throw GalleryError.failed("A click changed a locked checkout")
        }
        try press("Allow changes")
        try click(agents)
        guard try checked(grotto) == 1, try checked(agents) == 0, view.nativeToggles[agents.id] === agentsNative else {
            throw GalleryError.failed("Pointer deselection leaves the other checkout checked")
        }
        try validateControls()

        // Leaving the story retires its buttons. An old accessibility cell or action must stay inert.
        guard let stale = grottoNative.cell else { throw GalleryError.failed("Checkbox cell") }
        try open("Buttons")
        let retired = scene.state.flags
        grottoNative.performClick(nil)
        guard grottoNative.superview == nil, view.nativeToggles[grotto.id] == nil, !stale.isAccessibilityEnabled(),
            !stale.accessibilityPerformPress(), scene.state.flags == retired
        else { throw GalleryError.failed("A retired checkbox stayed live") }
    }
}
