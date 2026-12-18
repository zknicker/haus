import AppKit

extension Proof {
    func drag(_ from: Command, to point: CGPoint) throws {
        let start = CGPoint(x: from.bounds.midX, y: from.bounds.midY)
        let target: NSView
        if from.isPaneSplitter {
            guard let hit = view.hitTest(view.convert(start, to: view.superview)), hit === view.paneSplitter else {
                throw GalleryError.failed("Pointer missed the native pane divider")
            }
            target = hit
        } else {
            target = view
        }
        for type in [NSEvent.EventType.leftMouseDown, .leftMouseDragged, .leftMouseUp] {
            let location = view.convert(type == .leftMouseDown ? start : point, to: nil)
            guard
                let event = NSEvent.mouseEvent(
                    with: type, location: location, modifierFlags: [], timestamp: 0,
                    windowNumber: view.window!.windowNumber, context: nil, eventNumber: 1, clickCount: 1,
                    pressure: 1)
            else { throw GalleryError.failed("Drag") }
            if type == .leftMouseDown {
                target.mouseDown(with: event)
            } else if type == .leftMouseDragged {
                target.mouseDragged(with: event)
            } else {
                target.mouseUp(with: event)
            }
        }
    }

    private func checkShell() throws {
        try open("App shell")
        try press("Message Blippy")
        try insert("Verify the sidebar", editor: view.field.editor)
        try key("@command-newline")
        try insert("Keep the pins", editor: view.field.editor)
        let draft = scene.draft
        navigation.search()
        guard let editor = view.activeMenu?.filter?.field.currentEditor() as? NSTextView else {
            throw GalleryError.failed("Workspace search lost keyboard focus")
        }
        try insert("laun", editor: editor)
        try key("@enter")
        guard try find("Launch").selected != 0, scene.focused?.title == "Launch" else {
            throw GalleryError.failed("Workspace search didn't select and focus the Launch tab")
        }
        try press("Check the build")
        try press("Split panes")
        let split = try find("Resize panes").bounds
        try drag(find("Resize panes"), to: CGPoint(x: split.midX + 40, y: split.midY))
        try key("@left")
        try press("Close Launch")
        guard try find("Blippy").selected != 0, try find("Resize panes").bounds.midX > split.midX,
            view.field.editor.string == draft, draft.contains("\n")
        else { throw GalleryError.failed("The split or multiline draft was lost across tabs") }
        try save("Workspace draft")
        try press("Message Blippy")
        try key("@enter")
        guard scene.submitted == draft, scene.draft.isEmpty else { throw GalleryError.failed("Workspace send") }
        try press("Open checklist")
        guard try find("Check the build").selected != 0 else { throw GalleryError.failed("Lost checklist state") }
        try press("Close brief")
        try choose(find("New"), "product")
        guard scene.focused?.title == "product" else { throw GalleryError.failed("New tab lost focus") }
        let row = try find("Open product")
        view.focus(row)
        try key("@space")
        try key("@up")
        try key("@space")
        guard scene.controls.first(where: { $0.semanticRole == .movable })?.id == row.id else {
            throw GalleryError.failed("Favorite did not move")
        }
        try choose(find("Open product"), "Close tab")
        guard try find("Launch").selected != 0 else { throw GalleryError.failed("Closed the wrong favorite") }
        try validateControls()
    }

    func checkWorkspace() throws {
        try checkShell()
        try open("Sidebar")
        func names() -> [String] { scene.controls.filter { $0.semanticRole == .movable }.map(\.title) }
        let original = names()
        let product = try find("product")
        guard let ax = view.elements[product.id] else { throw GalleryError.failed("Product row") }
        ax.setAccessibilityFocused(true)
        try key("@space")
        try key("@up")
        guard names().first == "product", scene.focused?.title == "product", view.elements[product.id] === ax
        else { throw GalleryError.failed("Lost row identity") }
        try key("@escape")
        guard names() == original else { throw GalleryError.failed("Cancel reorder") }
        let end = try find("design").bounds
        try drag(product, to: CGPoint(x: end.midX, y: end.midY))
        guard names().last == "product" else { throw GalleryError.failed("Drop") }
        try choose(find("product"), "Mark as read")
        guard scene.state.flags & 2 != 0 else { throw GalleryError.failed("Row menu") }
        try open("Workspace tabs", "Split view")
        try press("product")
        try choose(find("product"), "Close tab")
        guard try find("control:Home").selected != 0, scene.focused?.title == "Home"
        else { throw GalleryError.failed("Wrong neighbor after close") }
        try choose(find("Reopen tab"), "product")
        try press("Home")
        try press("Close Home")
        guard try find("product").selected != 0, scene.focused?.title == "product"
        else { throw GalleryError.failed("Wrong neighbor at right edge") }
        try choose(find("Reopen tab"), "Home")
        guard try find("control:Home").selected != 0, scene.focused?.title == "Home" else {
            throw GalleryError.failed("Reopened tab must be selected and focused")
        }
        try press("Close Blippy")
        guard scene.state.selection == 2, try find("control:Home").selected != 0, scene.focused?.title == "Home" else {
            throw GalleryError.failed("Closing an inactive tab must keep selection and focus")
        }
        try key("@home")
        guard scene.state.selection == 1, scene.focused?.title == "product" else {
            throw GalleryError.failed("Home must select and focus the first tab")
        }
        try key("@end")
        guard scene.state.selection == 2, scene.focused?.title == "Home" else {
            throw GalleryError.failed("End must select and focus the last tab")
        }
        try save("Tab focus after close")
        try choose(find("Reopen tab"), "Blippy")
        let divider = try find("Resize panes")
        let x = divider.bounds.midX + 48
        try drag(divider, to: CGPoint(x: x, y: divider.bounds.midY))
        guard let split = view.paneSplitter,
            view.accessibilityChildren()?.compactMap({ $0 as? NSView }).filter({ $0.accessibilityRole() == .splitter }) == [split],
            view.elements[divider.id] == nil, split.isAccessibilityEnabled(),
            abs(try find("Resize panes").bounds.midX - x) <= 1, view.window?.firstResponder === split,
            scene.focusRing == nil
        else {
            throw GalleryError.failed("Drag must move the divider without a keyboard focus ring")
        }
        try key("@left")
        guard scene.focusRing == divider.id, view.window?.firstResponder === split,
            try find("Resize panes").bounds.midX < x, split.accessibilityPerformDecrement()
        else {
            throw GalleryError.failed("Keyboard resizing must show the ring without moving focus")
        }
        try open("Workspace tabs", "Browser")
        try checkBrowserSplitter()
        try open("Drive")
        guard let root = scene.controls.first(where: { $0.semanticRole == .link && $0.title == "Drive" })
        else { throw GalleryError.failed("Missing root") }
        try click(root)
        try press("Haus")
        try press("Product")
        try choose(find("Brief.md"), "Quick Look")
        guard scene.modal else { throw GalleryError.failed("Drive preview") }
        try key("@escape")
        guard scene.focused?.title == "Brief.md" else { throw GalleryError.failed("Drive menu return") }
        try open("Dialogs & sheets")
        try press("Rename Project")
        try insert("Discard", editor: view.field.editor)
        try key("@escape")
        try press("Rename Project")
        guard scene.draft.isEmpty, view.field.editor.string.isEmpty else {
            throw GalleryError.failed("Cancel dialog")
        }
        try insert("Roadmap", editor: view.field.editor)
        try key("@tab")
        try key("@tab")
        guard scene.focused?.title == "Save" else { throw GalleryError.failed("Dialog traversal") }
        try key("@enter")
        guard !scene.modal, scene.submitted == "Roadmap" else { throw GalleryError.failed("Dialog save") }
        try open("Search & commands")
        try press("Search or run a command…")
        try insert("wor", editor: view.field.editor)
        try key("@down")
        try key("@enter")
        guard view.window?.firstResponder === view.field.editor, scene.focused?.action == .edit,
            scene.state.selection == 3
        else {
            throw GalleryError.failed("Command")
        }
        try key("@escape")
        guard scene.draft.isEmpty, scene.focused?.action == .edit else { throw GalleryError.failed("Clear search") }
        try open("Inbox")
        try key("@2")
        guard !scene.controls.contains(where: { $0.action == .answer }),
            scene.items.contains(where: { $0.type == .text && $0.title == "You’re all caught up" })
        else { throw GalleryError.failed("Closed Decision still in Inbox") }
        try open("Date & time", "Calendar")
        let tomorrow = Calendar.current.date(byAdding: .day, value: 1, to: scene.date)!
        view.datePicker.dateValue = tomorrow
        guard view.datePicker.sendAction(view.datePicker.action, to: view.datePicker.target),
            Calendar.current.isDate(scene.date, inSameDayAs: tomorrow)
        else {
            throw GalleryError.failed("Calendar")
        }
        try save("Calendar")
        try open("Emoji & reactions")
        for cell in scene.controls.filter({ $0.semanticRole == .gridCell }).prefix(10) { try click(cell) }
        let more = try find("More reactions")
        try click(more)
        guard let picker = scene.accessibleItems.first(where: { $0.type == .card }),
            abs(picker.bounds.maxX - more.bounds.maxX) < 1
        else { throw GalleryError.failed("Overflow reactions lost their anchor") }
        try key("@escape")
        print("Verified sidebar moves, context actions, tabs and splits, Drive, forms, commands and dates")
    }

    private func checkBrowserSplitter() throws {
        let control = try find("Resize panes")
        guard let split = view.paneSplitter, let maximum = split.accessibilityMaxValue() as? NSNumber else {
            throw GalleryError.failed("Missing Browser splitter or resize limit")
        }
        view.focus(control)
        try key("@right")
        guard try find("Resize panes").bounds.minX > control.bounds.minX, view.paneSplitter === split,
            scene.focusRing == control.id,
            view.window?.firstResponder === split else {
            throw GalleryError.failed("Keyboard resize must keep focus and move the Browser divider")
        }
        try click(try find("Resize panes"))
        guard view.window?.firstResponder === split, scene.focusRing == nil else {
            throw GalleryError.failed("Clicking the focused Browser divider must hide its keyboard ring")
        }
        split.setAccessibilityValue(maximum.doubleValue + 100)
        guard split.accessibilityValue() as? NSNumber == maximum, !split.accessibilityPerformIncrement() else {
            throw GalleryError.failed("Browser AX resize must stop at the divider limit")
        }
        try key("@end")
        guard scene.focusRing == control.id, view.window?.firstResponder === split else {
            throw GalleryError.failed("Keyboard focus at the limit must show the Browser divider's ring")
        }
        try key("@tab")
        guard scene.focus != control.id, view.window?.firstResponder !== split else {
            throw GalleryError.failed("Tab must leave the Browser divider")
        }
        view.openMenu(try find("product"))
        let point = CGPoint(x: split.frame.midX, y: split.frame.midY)
        guard view.activeMenu != nil, !split.isAccessibilityElement(), !split.accessibilityPerformDecrement(),
            view.hitTest(view.convert(point, to: view.superview)) !== split
        else { throw GalleryError.failed("The Browser divider must yield pointer and AX input to its overlay") }
        view.closeMenu()
        guard view.paneSplitter === split, split.isAccessibilityEnabled() else {
            throw GalleryError.failed("Closing the overlay must restore the same Browser divider")
        }
    }
}
