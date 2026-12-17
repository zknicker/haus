import AppKit

private final class AccessibleMenuOption: NSAccessibilityElement {
    nonisolated let request: @MainActor @Sendable (Bool) -> Bool

    @MainActor init(view: GalleryView, menu: GalleryMenu, list: NSAccessibilityElement, index: Int) {
        request = { [weak view, weak menu, weak list] activate in
            guard let view, let menu, let list, view.activeMenu === menu, menu.accessibility?.element === list,
                view.scene.generation == menu.generation, menu.options[index].menuEnabled
            else { return false }
            view.scene.keyboardNavigation = true
            menu.surface.showsFocus = true
            if activate { view.commitMenu(index) } else { menu.focus(index) }
            return true
        }
        super.init()
        setAccessibilityRole(menu.filter == nil ? .menuItem : .row)
        setAccessibilityLabel(menu.options[index].title)
        setAccessibilityEnabled(menu.options[index].menuEnabled)
        setAccessibilitySelected(menu.options[index].menuSelected)
        if menu.options[index].menuSelected { setAccessibilityValueDescription("Selected") }
    }

    override func accessibilityPerformPress() -> Bool {
        MainActor.assumeIsolated { [request] in request(true) }
    }

    override func setAccessibilityFocused(_ value: Bool) {
        if value { _ = MainActor.assumeIsolated { [request] in request(false) } }
    }

    func updateFocus(_ value: Bool) { super.setAccessibilityFocused(value) }
}

@MainActor final class MenuAccessibility {
    let element = NSAccessibilityElement()
    private let options: [NSAccessibilityElement?]
    private weak var menu: GalleryMenu?
    private var lastFocus: Int?

    init(view: GalleryView, menu: GalleryMenu) {
        self.menu = menu
        let list = element
        options = menu.options.enumerated().map { index, option in
            switch option.menuDecoration {
            case .header:
                let heading = NSAccessibilityElement()
                heading.setAccessibilityRole(NSAccessibility.Role(rawValue: "AXHeading"))
                heading.setAccessibilityLabel(option.title)
                return heading
            case .separator:
                return nil
            case nil:
                return AccessibleMenuOption(view: view, menu: menu, list: list, index: index)
            }
        }
        element.setAccessibilityRole(menu.filter == nil ? .menu : .list)
        element.setAccessibilityLabel(menu.owner.title)
        element.setAccessibilityParent(view)
        for option in options { option?.setAccessibilityParent(element) }
    }

    func update() {
        guard let menu, let window = menu.surface.window else { return }
        let surface = menu.surface
        element.setAccessibilityFrame(window.convertToScreen(surface.convert(surface.panel, to: nil)))
        element.setAccessibilityChildren(surface.visibleRows.compactMap { index in
            guard let option = options[index] else { return nil }
            option.setAccessibilityFrame(window.convertToScreen(surface.convert(surface.visibleRowBounds(index), to: nil)))
            (option as? AccessibleMenuOption)?.updateFocus(surface.focused == index)
            return option
        })
        if let focused = surface.focused, lastFocus != focused, surface.visibleRows.contains(focused),
            let option = options[focused] as? AccessibleMenuOption
        {
            NSAccessibility.post(element: option, notification: .focusedUIElementChanged)
        }
        lastFocus = surface.focused
    }
}
