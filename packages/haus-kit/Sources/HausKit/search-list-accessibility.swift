import AppKit

private final class AccessibleItem: NSAccessibilityElement {
    nonisolated let request: @MainActor @Sendable (Bool) -> Bool

    @MainActor init(list: KitSearchList, element: NSAccessibilityElement, index: Int) {
        let item = list.items[index]
        request = { [weak list, weak element] activate in
            guard let list, let element, list.accessibility?.element === element, !list.surface.isClosing,
                list.items.indices.contains(index), list.items[index].available
            else { return false }
            list.onInput?()
            list.surface.showsFocus = true
            if activate { list.commit(index) } else { list.focus(index) }
            return true
        }
        super.init()
        setAccessibilityRole(list.search == nil ? .menuItem : .row)
        setAccessibilityIdentifier(item.id)
        setAccessibilityLabel(item.title)
        setAccessibilityEnabled(item.enabled)
        setAccessibilitySelected(item.selected)
        if item.selected { setAccessibilityValueDescription("Selected") }
    }

    override func accessibilityPerformPress() -> Bool {
        MainActor.assumeIsolated { [request] in request(true) }
    }

    override func setAccessibilityFocused(_ value: Bool) {
        if value { _ = MainActor.assumeIsolated { [request] in request(false) } }
    }

    func updateFocus(_ value: Bool) { super.setAccessibilityFocused(value) }
}

/// One list element with a row per visible item, rebuilt whenever a search replaces the rows.
@MainActor public final class KitSearchListAccessibility {
    public let element = NSAccessibilityElement()
    private let options: [NSAccessibilityElement?]
    private weak var list: KitSearchList?
    private var lastFocus: Int?

    init(_ list: KitSearchList) {
        self.list = list
        let container = element
        options = list.items.enumerated().map { index, item in
            switch item.kind {
            case .heading:
                let heading = NSAccessibilityElement()
                heading.setAccessibilityRole(NSAccessibility.Role(rawValue: "AXHeading"))
                heading.setAccessibilityLabel(item.title)
                return heading
            case .divider: return nil
            case .option: return AccessibleItem(list: list, element: container, index: index)
            }
        }
        element.setAccessibilityRole(list.search == nil ? .menu : .list)
        element.setAccessibilityLabel(list.title)
        element.setAccessibilityParent(list.surface.superview)
        for option in options { option?.setAccessibilityParent(element) }
    }

    public func update() {
        guard let surface = list?.surface, let window = surface.window else { return }
        element.setAccessibilityFrame(window.convertToScreen(surface.convert(surface.panel, to: nil)))
        element.setAccessibilityChildren(surface.visibleRows.compactMap { index in
            guard let option = options[index] else { return nil }
            option.setAccessibilityFrame(window.convertToScreen(surface.convert(surface.visibleRowBounds(index), to: nil)))
            (option as? AccessibleItem)?.updateFocus(surface.focused == index)
            return option
        })
        if let focused = surface.focused, lastFocus != focused, surface.visibleRows.contains(focused),
            let option = options[focused] as? AccessibleItem
        {
            NSAccessibility.post(element: option, notification: .focusedUIElementChanged)
        }
        lastFocus = surface.focused
    }
}
