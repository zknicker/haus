import AppKit

/// AppKit invokes the action methods on the main thread. Look up the current item by ID,
/// so an old accessibility reference can never dispatch to a replacement story.
final class AccessibleControl: NSAccessibilityElement {
    nonisolated let dispatch: @MainActor @Sendable (Request) -> Bool
    enum Request { case press, increase, decrease, brighter, dimmer, menu, focus }

    @MainActor init(view: GalleryView, id: String) {
        let generation = view.scene.generation
        dispatch = { [weak view] request in
            guard let view, view.scene.generation == generation,
                let item = view.scene.controls.first(where: { $0.id == id })
            else { return false }
            view.scene.keyboardNavigation = true
            switch request {
            case .press:
                guard !item.adjustable else { return false }
                view.activate(item)
            case .increase, .decrease:
                guard item.adjustable else { return false }
                view.scene.adjust(item, by: request == .increase ? 1 : -1)
            case .brighter, .dimmer:
                guard item.action == .saturation else { return false }
                view.scene.adjust(item, by: request == .brighter ? 1 : -1, vertical: true)
            case .menu:
                guard view.contextMenu(for: item) != nil else { return false }
                view.showMenu(for: item)
            case .focus: view.focus(item)
            }
            return true
        }
        super.init()
    }

    override func accessibilityPerformPress() -> Bool {
        MainActor.assumeIsolated { [dispatch] in dispatch(.press) }
    }
    override func accessibilityPerformIncrement() -> Bool {
        MainActor.assumeIsolated { [dispatch] in dispatch(.increase) }
    }
    override func accessibilityPerformDecrement() -> Bool {
        MainActor.assumeIsolated { [dispatch] in dispatch(.decrease) }
    }
    override func accessibilityPerformShowMenu() -> Bool {
        MainActor.assumeIsolated { [dispatch] in dispatch(.menu) }
    }
    override func setAccessibilityFocused(_ value: Bool) {
        if value { _ = MainActor.assumeIsolated { [dispatch] in dispatch(.focus) } }
    }
    func updateFocus(_ focused: Bool) { super.setAccessibilityFocused(focused) }
}

extension GalleryView {
    func updateAccessibility() {
        guard let window else { return }
        setAccessibilityElement(false)
        let replace = axGeneration != scene.generation
        var next: [String: AccessibleControl] = [:]
        var children: [Any] = []
        let items = scene.accessibleItems
        let labelled = Set(items.filter { $0.type == .target || $0.type == .disabled }.map(\.title))
        for (index, control) in items.enumerated() {
            let rect = window.convertToScreen(convert(control.bounds, to: nil))
            switch control.type {
            case .text, .value:
                let text = scene.text(control)
                if text.isEmpty || labelled.contains(text) { continue }
                let element = NSAccessibilityElement()
                element.setAccessibilityRole(.staticText)
                element.setAccessibilityParent(self)
                element.setAccessibilityFrame(rect)
                element.setAccessibilityValue(text)
                children.append(element)
            case .target, .disabled, .readout:
                if let text = readable[control.id]?.documentView {
                    children.append(text)
                    continue
                }
                if control.action == .search {
                    children.append(finder.editor)
                    continue
                }
                if control.action == .edit && control.type == .target {
                    children.append(field.editor)
                    continue
                }
                if control.action == .date {
                    children.append(datePicker)
                    continue
                }
                let key = control.type == .readout ? "readout/\(index)" : control.id
                let child = (replace ? nil : elements[key]) ?? AccessibleControl(view: self, id: key)
                child.setAccessibilityParent(self)
                child.setAccessibilityIdentifier(key)
                child.setAccessibilityFrame(rect)
                child.setAccessibilityLabel(control.title)
                child.setAccessibilityEnabled(control.type != .disabled)
                child.updateFocus(scene.focus == key)
                let previous = child.accessibilityValue() as? Int
                let selected = control.selected != 0
                child.setAccessibilitySelected(selected)
                switch control.semanticRole {
                case .splitter:
                    child.setAccessibilityRole(.splitter)
                    child.setAccessibilityOrientation(.vertical)
                    child.setAccessibilityValue(Int(control.value))
                case .editor: child.setAccessibilityRole(.textArea)
                case .field: child.setAccessibilityRole(.textField)
                case .colorWell:
                    child.setAccessibilityRole(.button)
                    child.setAccessibilityValue(scene.state.colorHex)
                    child.setAccessibilityHelp("Open the color picker.")
                case .slider, .progress:
                    child.setAccessibilityRole(control.semanticRole == .slider ? .slider : .progressIndicator)
                    child.setAccessibilityMinValue(0)
                    child.setAccessibilityMaxValue(control.action == .hue ? 360 : 100)
                    child.setAccessibilityValue(Int(control.value))
                    if control.action == .saturation {
                        let level = Int((scene.state.color.brightness * 100).rounded())
                        child.setAccessibilityValueDescription("\(control.value)% saturation, \(level)% brightness")
                        child.setAccessibilityHelp(
                            "Left or right changes saturation. Up or down changes brightness.")
                        let dispatch = child.dispatch
                        child.setAccessibilityCustomActions([
                            NSAccessibilityCustomAction(name: "Increase brightness") {
                                MainActor.assumeIsolated { dispatch(.brighter) }
                            },
                            NSAccessibilityCustomAction(name: "Decrease brightness") {
                                MainActor.assumeIsolated { dispatch(.dimmer) }
                            },
                        ])
                    } else {
                        child.setAccessibilityValueDescription(
                            control.action == .hue ? "\(control.value)°" : "\(control.value)%")
                    }
                case .radio, .tab, .check, .toggle, .gridCell:
                    child.setAccessibilityRole(
                        [ControlRole.radio, .tab].contains(control.semanticRole) ? .radioButton : .checkBox)
                    child.setAccessibilityValue(Int(control.selected))
                case .popup:
                    child.setAccessibilityRole(.popUpButton)
                    child.setAccessibilityValue(scene.menus[key]?.first { $0.selected != 0 }?.title)
                case .disclosure:
                    child.setAccessibilityRole(.disclosureTriangle)
                    child.setAccessibilityExpanded(selected)
                    child.setAccessibilityValue(Int(control.selected))
                case .link: child.setAccessibilityRole(.link)
                case .row, .movable:
                    if control.semanticRole == .movable {
                        child.setAccessibilityHelp(
                            "Space to lift, arrows to move, Space to drop, Escape to cancel.")
                    }
                    child.setAccessibilityRole(.button)
                    child.setAccessibilityValueDescription(selected ? "Selected" : nil)
                default: child.setAccessibilityRole(.button)
                }
                if scene.menus[key] != nil && control.semanticRole != .movable {
                    child.setAccessibilityHelp("Control-Return for options.")
                }
                if let previous, previous != child.accessibilityValue() as? Int {
                    NSAccessibility.post(element: child, notification: .valueChanged)
                }
                next[key] = child
                children.append(child)
            default: continue
            }
        }
        let changed = replace || next.keys != elements.keys
        elements = next
        axGeneration = scene.generation
        setAccessibilityChildren(children)
        if changed { NSAccessibility.post(element: self, notification: .layoutChanged) }
        if replace || announcedFocus != scene.focus, let id = scene.focus, let focused = next[id] {
            NSAccessibility.post(element: focused, notification: .focusedUIElementChanged)
        }
        announcedFocus = scene.focus
    }
}
