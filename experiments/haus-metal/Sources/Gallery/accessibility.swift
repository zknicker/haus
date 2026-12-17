import AppKit

@MainActor final class AccessibleControl: NSAccessibilityElement {
    nonisolated let activate: (@MainActor @Sendable () -> Void)?
    nonisolated let adjust: (@MainActor @Sendable (Int32) -> Void)?
    init(scene: Scene, control: Command) {
        let action = control.action
        let value = control.value
        if action == .amount {
            activate = nil
            adjust = { [weak scene] step in
                if let scene { scene.send(.amount, scene.state.amount + step) }
            }
        } else {
            adjust = nil
            let key = control.id
            activate = { [weak scene] in
                guard let scene, scene.controls.contains(where: { $0.id == key }) else { return }
                scene.send(action, value)
            }
        }
        super.init()
    }
    override func accessibilityPerformPress() -> Bool {
        guard let activate else { return false }
        Task { @MainActor in activate() }
        return true
    }
    override func accessibilityPerformIncrement() -> Bool {
        guard let adjust else { return false }
        Task { @MainActor in adjust(5) }
        return true
    }
    override func accessibilityPerformDecrement() -> Bool {
        guard let adjust else { return false }
        Task { @MainActor in adjust(-5) }
        return true
    }
}

extension GalleryView {
    func updateAccessibility() {
        guard let window else { return }
        setAccessibilityElement(false)
        let children = scene.controls.map { control in
            let element = AccessibleControl(scene: scene, control: control)
            element.setAccessibilityParent(self)
            element.setAccessibilityLabel(control.title)
            element.setAccessibilityFrame(window.convertToScreen(convert(control.bounds, to: nil)))
            element.setAccessibilityRole(.button)
            element.setAccessibilityEnabled(true)
            if control.action == .amount {
                element.setAccessibilityRole(.slider)
                element.setAccessibilityMinValue(0)
                element.setAccessibilityMaxValue(100)
                element.setAccessibilityValue(Int(scene.state.amount))

            } else {
                if control.action == .toggle {
                    element.setAccessibilityRole(.checkBox)
                    element.setAccessibilityValue(Int(scene.state.toggle))
                }
                switch control.action {
                case .open: element.setAccessibilitySelected(control.value == scene.state.page)
                case .variant, .choose: element.setAccessibilitySelected(control.value == scene.state.variant)
                case .palette: element.setAccessibilitySelected(control.value == scene.state.palette)
                case .size: element.setAccessibilitySelected(control.value == scene.state.size)
                case .speed: element.setAccessibilitySelected(control.value == scene.state.speed)
                default: break
                }
            }
            return element
        }
        setAccessibilityChildren(children)
    }
}
