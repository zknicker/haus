import AppKit

extension Proof {
    func checkBrowserAddress() throws {
        try open(GalleryBrowserAddress.page)
        let address = try find("Page address")
        let editor = view.field.editor
        try click(address)
        guard let panel = view.browserAddress.surface,
            editor.accessibilityRole() == .comboBox, editor.isAccessibilityExpanded(),
            let list = browserListAX(), list.accessibilityRole() == .list,
            browserOptions(list).map({ $0.accessibilityLabel() ?? "" }) ==
                ["Haus shortcuts", "Haus workspace guide", "Release notes"],
            view.window?.firstResponder === editor
        else { throw GalleryError.failed("The address combo owns an accessible recent-history list") }
        let anchor = scene.controlFrame(address).bounds
        let placed = view.convert(panel.panel, from: panel)
        guard placed.minX == anchor.minX, placed.minY >= anchor.maxY, view.bounds.contains(placed) else {
            throw GalleryError.failed("History places at the address field’s lower leading edge")
        }
        try save("Browser recent history")
        let stale = browserOptions(list)[0]
        try key("@escape")
        guard view.browserAddress.surface == nil, !editor.isAccessibilityExpanded(),
            !stale.accessibilityPerformPress(), view.window?.firstResponder === editor else {
            throw GalleryError.failed("First Escape dismisses recent visits and invalidates the old list")
        }
        try key("@right")
        try key("@escape")
        guard editor.string == GalleryBrowserAddress.start, scene.submitted.isEmpty,
            editor.selectedRange() == NSRange(location: 0, length: editor.string.utf16.count) else {
            throw GalleryError.failed("Second Escape selects the current address without navigation")
        }

        try key("@down")
        guard try selectedBrowserSuggestion() == "Haus shortcuts" else {
            throw GalleryError.failed("Down reopens history and highlights its first visit")
        }
        try browserShiftDelete(editor)
        guard let updated = browserListAX(), browserOptions(updated).map({ $0.accessibilityLabel() ?? "" }) ==
            ["Haus workspace guide", "Release notes"], view.window?.firstResponder === editor else {
            throw GalleryError.failed("Shift-Delete removes only the highlighted history visit")
        }

        try insert("workspace", editor: editor)
        guard let matched = browserListAX(), browserOptions(matched).map({ $0.accessibilityLabel() ?? "" }) ==
            ["Search Google for “workspace”", "Haus workspace guide"],
            try selectedBrowserSuggestion() == "Search Google for “workspace”" else {
            throw GalleryError.failed("Typed input exposes its search action and ranked matching visit")
        }
        try save("Browser filtered history")
        try key("@escape")
        guard view.browserAddress.surface == nil, editor.string == GalleryBrowserAddress.start,
            scene.submitted.isEmpty, view.window?.firstResponder === editor else {
            throw GalleryError.failed("Escape restores uncommitted typed changes to the current page")
        }

        try insert("workspace", editor: editor)
        try key("@down")
        guard try selectedBrowserSuggestion() == "Haus workspace guide" else {
            throw GalleryError.failed("Down moves active option while the input remains first responder")
        }
        try key("@enter")
        guard scene.submitted == GalleryBrowserAddress.history[1].url,
            view.browserAddress.surface == nil, view.window?.firstResponder === view else {
            throw GalleryError.failed("Return opens the highlighted visit locally, then exits editing")
        }

        try click(address)
        guard let list = browserListAX(), let release = browserOptions(list).first,
            release.accessibilityLabel() == "Release notes", release.accessibilityPerformPress(),
            scene.submitted == GalleryBrowserAddress.history[2].url,
            !release.accessibilityPerformPress() else {
            throw GalleryError.failed("AX selection excludes the current URL and cannot reuse a dismissed row")
        }

        try click(address)
        guard let menu = view.browserAddress.surface, let first = menu.visibleRows.first else {
            throw GalleryError.failed("Missing pointer-selectable recent visit")
        }
        let rect = view.convert(menu.visibleRowBounds(first), from: menu)
        try pointerClick(at: CGPoint(x: rect.midX, y: rect.midY))
        guard scene.submitted == GalleryBrowserAddress.history[1].url else {
            throw GalleryError.failed("Clicking through the popover commits the associated visit")
        }

        for (value, expected) in [
            ("haus.chat/changelog", "https://haus.chat/changelog"),
            ("localhost:3000/app", "http://localhost:3000/app"),
            ("127.0.0.1:8080", "http://127.0.0.1:8080"),
        ] {
            try click(address)
            try insert(value, editor: editor)
            guard try selectedBrowserSuggestion() == "Go to " + value else {
                throw GalleryError.failed("A domain or local port remains a direct Go action")
            }
            try key("@enter")
            guard scene.submitted == expected, view.browserAddress.surface == nil else {
                throw GalleryError.failed("Custom address is recorded as a local navigation")
            }
        }

    }

    private func browserListAX() -> NSAccessibilityElement? {
        view.accessibilityChildren()?.compactMap { $0 as? NSAccessibilityElement }
            .first { $0.accessibilityLabel() == "Address suggestions" }
    }

    private func browserOptions(_ list: NSAccessibilityElement) -> [NSAccessibilityElement] {
        list.accessibilityChildren()?.compactMap { $0 as? NSAccessibilityElement } ?? []
    }

    private func selectedBrowserSuggestion() throws -> String {
        guard view.window?.firstResponder === view.field.editor, let list = browserListAX(),
            let option = browserOptions(list).first(where: { $0.isAccessibilitySelected() }),
            let label = option.accessibilityLabel()
        else { throw GalleryError.failed("Missing active browser item or text focus") }
        return label
    }

    private func browserShiftDelete(_ editor: NSTextView) throws {
        guard let window = view.window, let event = NSEvent.keyEvent(
            with: .keyDown, location: .zero, modifierFlags: .shift, timestamp: 0,
            windowNumber: window.windowNumber, context: nil, characters: "\u{F728}",
            charactersIgnoringModifiers: "\u{F728}", isARepeat: false, keyCode: 117)
        else { throw GalleryError.failed("Shift-Delete event") }
        editor.keyDown(with: event)
    }
}
