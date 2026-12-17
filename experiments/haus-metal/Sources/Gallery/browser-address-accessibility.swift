import AppKit

private final class BrowserSuggestionElement: NSAccessibilityElement {
    nonisolated let select: @MainActor @Sendable () -> Bool

    @MainActor init(select: @escaping @MainActor @Sendable () -> Bool) {
        self.select = select
        super.init()
    }

    override func accessibilityPerformPress() -> Bool {
        MainActor.assumeIsolated { [select] in select() }
    }
}

extension GalleryBrowserAddress {
    func accessibility(in host: GalleryView, editor: NSTextView) -> NSAccessibilityElement? {
        guard let surface, let window = host.window else {
            editor.setAccessibilityExpanded(false)
            editor.setAccessibilityLinkedUIElements(nil)
            return nil
        }
        let list = NSAccessibilityElement()
        list.setAccessibilityRole(.list)
        list.setAccessibilityLabel("Address suggestions")
        list.setAccessibilityParent(host)
        list.setAccessibilityFrame(window.convertToScreen(surface.convert(surface.panel, to: nil)))
        let rev = revision
        let children = surface.visibleRows.map { index in
            let row = rows[index]
            let element = BrowserSuggestionElement { [weak host] in
                guard let host else { return false }
                return host.browserAddress.commit(id: row.id, revision: rev, in: host)
            }
            element.setAccessibilityRole(.row)
            element.setAccessibilityLabel(row.label)
            element.setAccessibilityIdentifier(row.id)
            element.setAccessibilityHelp(row.detail)
            element.setAccessibilityEnabled(true)
            element.setAccessibilitySelected(index == highlighted)
            element.setAccessibilityParent(list)
            element.setAccessibilityFrame(window.convertToScreen(surface.convert(surface.visibleRowBounds(index), to: nil)))
            return element
        }
        list.setAccessibilityChildren(children)
        let selected = children.filter { $0.isAccessibilitySelected() }
        list.setAccessibilitySelectedChildren(selected)
        editor.setAccessibilityLinkedUIElements([list] + selected)
        editor.setAccessibilityExpanded(true)
        return list
    }
}
