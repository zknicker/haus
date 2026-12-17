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
        guard let linked = scene.accessibleItems.first(where: { $0.type == .disabled && $0.title == "team/design-system" }),
            let linkedAX = view.elements[linked.id], linkedAX.accessibilityRole() == .checkBox,
            !linkedAX.isAccessibilityEnabled(), !linkedAX.accessibilityPerformPress(),
            view.control(at: CGPoint(x: linked.bounds.midX, y: linked.bounds.midY)) == nil
        else { throw GalleryError.failed("Already-linked checkouts remain visible and unavailable") }
        view.focus(grotto)
        try key("@space")
        try key("@tab")
        guard scene.focused?.id == agents.id else {
            throw GalleryError.failed("Checkboxes have independent Tab stops")
        }
        try key("@space")
        guard view.elements[grotto.id]?.accessibilityValue() as? Int == 1,
            view.elements[agents.id]?.accessibilityValue() as? Int == 1
        else { throw GalleryError.failed("Both checkout choices can be selected independently") }
        try save("Checkout checkboxes")
        try press("Allow changes")
        guard let locked = view.elements[grotto.id], !locked.isAccessibilityEnabled(),
            locked.accessibilityValue() as? Int == 1, !locked.accessibilityPerformPress()
        else { throw GalleryError.failed("Locking the group retains its checked values") }
        try press("Allow changes")
        try click(agents)
        guard view.elements[grotto.id]?.accessibilityValue() as? Int == 1,
            view.elements[agents.id]?.accessibilityValue() as? Int == 0
        else { throw GalleryError.failed("Pointer deselection leaves the other checkout checked") }
        try validateControls()
    }
}
