import AppKit

extension Proof {
    func choose(_ control: Command, _ title: String) throws {
        if control.action == .nativePicker {
            try click(control)
            guard let picker = view.nativePickers[control.id], let menu = picker.menu,
                let item = menu.item(withTitle: title), item.isEnabled
            else {
                throw GalleryError.failed("Missing native menu item \(control.title) / \(title)")
            }
            menu.performActionForItem(at: menu.index(of: item))
            guard picker.selectedItem?.title == title, view.activeMenu == nil else {
                throw GalleryError.failed("Native \(control.title) picker did not select \(title)")
            }
            print("Native menu", control.title, title)
            return
        }
        if control.action == .menu {
            if view.activeMenu?.owner.id != control.id { try click(control) }
            guard let menu = view.activeMenu, menu.owner.id == control.id,
                let index = menu.options.firstIndex(where: { $0.title == title && $0.menuEnabled }),
                menu.surface.visibleRows.contains(index)
            else { throw GalleryError.failed("Missing visible menu item \(control.title) / \(title)") }
            try clickMenuRow(menu, index)
            guard view.activeMenu == nil else { throw GalleryError.failed("Menu didn't commit \(title)") }
            print("Anchored menu", control.title, title)
            return
        }
        let point = view.convert(CGPoint(x: control.bounds.midX, y: control.bounds.midY), to: nil)
        guard
            let event = NSEvent.mouseEvent(
                with: .rightMouseDown, location: point,
                modifierFlags: [], timestamp: 0, windowNumber: view.window!.windowNumber,
                context: nil, eventNumber: 1, clickCount: 1, pressure: 1),
            let hit = view.hitTest(view.superview?.convert(point, from: nil) ?? point)
        else { throw GalleryError.failed("Menu target") }
        if view.scene.menus[control.id]?.contains(where: { $0.semanticRole == .popup }) == true {
            guard hit is Readable else { throw GalleryError.failed("Missed the selectable text") }
            hit.rightMouseDown(with: event)
            guard scene.modal else { throw GalleryError.failed("Context did not open") }
            if title != "Message actions" { try press(title) }
            return
        }
        guard let menu = (view.readable[control.id]?.documentView ?? view).menu(for: event),
            let item = menu.item(withTitle: title), item.isEnabled
        else {
            throw GalleryError.failed("Missing menu item \(control.title) / \(title)")
        }
        menu.performActionForItem(at: menu.index(of: item))
        print("Menu", control.title, title)
    }

    /// Pumps the run loop until `condition` holds or `timeout` passes; returns whether it held.
    func waitFor(_ condition: () -> Bool, timeout: TimeInterval = 1) -> Bool {
        let deadline = Date().addingTimeInterval(timeout)
        while !condition(), Date() < deadline {
            RunLoop.main.run(mode: .default, before: min(deadline, Date().addingTimeInterval(0.02)))
        }
        return condition()
    }

    func clickMenuRow(_ menu: GalleryMenu, _ index: Int) throws {
        let row = menu.surface.visibleRowBounds(index)
        let point = view.convert(CGPoint(x: row.midX, y: row.midY), from: menu.surface)
        try pointerClick(at: point)
    }

    func checkAnchoredMenus() throws {
        try open("Select & menus", "Inline")
        let picker = try find("Project")
        guard let field = view.nativePickers[picker.id], let cell = field.cell, cell.accessibilityRole() == .popUpButton,
            cell.accessibilityLabel() == "Project", cell.accessibilityValue() as? String == "planning",
            view.accessibilityChildren()?.contains(where: { ($0 as AnyObject) === cell }) == true,
            view.elements[picker.id] == nil, field.item(withTitle: "Archived project")?.isEnabled == false
        else { throw GalleryError.failed("Inline Project popup accessibility or disabled option") }
        try click(picker)
        guard view.window?.firstResponder === field else {
            throw GalleryError.failed("Inline Project popup focus")
        }
        try key("@tab")
        guard view.window?.firstResponder !== field else {
            throw GalleryError.failed("Tab did not leave inline Project popup")
        }
        try key("@back")
        guard view.window?.firstResponder === field else {
            throw GalleryError.failed("Shift-Tab did not restore inline Project popup focus")
        }
        for mode in [scene.light, 1 - scene.light] {
            if scene.light != mode { try press("Change theme") }
            view.scene.keyboardNavigation = true
            view.focus(picker)
            try save(mode == 0 ? "Inline select-dark" : "Inline select-light")
        }
        let options = field.itemArray.compactMap { item in
            (item.representedObject as? String).map { KitPicker.Option(id: $0, title: item.title, enabled: item.isEnabled) }
        }
        let selected = field.selectedID
        field.update(options: options.reversed(), selectedID: selected, enabled: true)
        guard field.indexOfSelectedItem == 3, field.selectedID == selected, field.cell === cell,
            field.item(at: 0)?.isEnabled == false, view.window?.firstResponder === field
        else { throw GalleryError.failed("Inline Project popup changed its selection, disabled option or focus on reorder") }
        field.update(options: options, selectedID: selected, enabled: false)
        guard !cell.isAccessibilityEnabled(), !field.acceptsFirstResponder else {
            throw GalleryError.failed("Disabled inline Project popup remained available")
        }
        view.alignNativePickers()
        try choose(picker, "product")
        guard scene.state.project == 1, cell.accessibilityValue() as? String == "product",
            view.window?.firstResponder === field
        else { throw GalleryError.failed("Native menu action did not update the Project or keep focus") }

        try open("Context menus")
        guard field.superview == nil, !cell.isAccessibilityEnabled() else {
            throw GalleryError.failed("A previous story retained an active Project picker")
        }
        let actions = try find("More actions")
        let row = try find("product")
        try choose(row, "Copy name")
        guard view.clipboard.string(forType: .string) == row.title else {
            throw GalleryError.failed("Native context copy did not use the row name")
        }
        try choose(actions, "Copy name")
        guard view.clipboard.string(forType: .string) == row.title else {
            throw GalleryError.failed("Action dropdown copy did not use the row name")
        }
        try click(actions)
        guard let dropdown = view.activeMenu, !dropdown.surface.isSelection else {
            throw GalleryError.failed("Action dropdown")
        }
        try save("More actions-open")
        try choose(actions, "Pin")
        guard scene.state.flags & 1 != 0 else { throw GalleryError.failed("Dropdown did not apply Pin") }
        try key("@back")
        try key("@tab")
        guard view.tooltip.surface != nil, scene.focused?.id == actions.id else {
            throw GalleryError.failed("Keyboard tooltip")
        }
        try save("More actions-tooltip")
        try key("@escape")
        guard view.tooltip.surface == nil, scene.focused?.id == actions.id else {
            throw GalleryError.failed("Escape did not dismiss the tooltip")
        }
        try hover(actions)
        guard waitFor({ view.tooltip.surface != nil }), let shown = view.tooltip.surface else {
            throw GalleryError.failed("Hover tooltip delay")
        }
        let away = try pointer(.mouseMoved, at: CGPoint(x: 1, y: 1))
        view.mouseMoved(with: away)
        try hover(actions)
        _ = waitFor({ false }, timeout: 0.4)  // outlast the 120 ms exit grace
        guard view.tooltip.surface === shown else {
            throw GalleryError.failed("Tooltip re-entry did not keep the visible tooltip")
        }
        view.mouseMoved(with: away)
        guard waitFor({ view.tooltip.surface == nil }) else {
            throw GalleryError.failed("Tooltip stayed after pointer exit")
        }
        print("Verified visible menu choices, compact placement, disabled options, keyboard and pointer selection, dismissal, focus return, accessibility and tooltips")
        try checkIssueActions()
    }

    private func checkIssueActions() throws {
        try open("Context menus", "Issue")
        let trigger = try find("HAU-128 actions")
        for mode in [scene.light, 1 - scene.light] {
            if scene.light != mode { try press("Change theme") }
            try click(trigger)
            guard let menu = view.activeMenu, !menu.surface.isSelection,
                let rows = menu.accessibility?.element.accessibilityChildren() as? [NSAccessibilityElement],
                rows.map({ $0.accessibilityLabel() }) == ["Status", "Backlog", "Todo", "In progress", "Done", "Canceled", "Copy code", "Copy link"],
                rows[0].accessibilityRole()?.rawValue == "AXHeading", !rows[0].isAccessibilityFocused(),
                rows[1].isAccessibilitySelected(), menu.surface.focused == 1
            else { throw GalleryError.failed("Issue status heading and accessible menu items") }
            let panel = view.convert(menu.surface.panel, from: menu.surface)
            guard panel.maxX == trigger.bounds.maxX, menu.surface.rowBounds(6).height < menu.surface.rowBounds(5).height
            else { throw GalleryError.failed("Issue menu placement and compact separator") }
            try save(mode == 0 ? "Issue actions-dark" : "Issue actions-light")
            try clickMenuRow(menu, 0)
            try clickMenuRow(menu, 6)
            guard view.activeMenu === menu, scene.state.selection == 0 else {
                throw GalleryError.failed("Issue menu decorations accepted pointer input")
            }
            try key("@end")
            try key("@down")
            guard menu.surface.focused == 1 else { throw GalleryError.failed("Wrap past issue status heading") }
            try key("@up")
            try key("@up")
            try key("@up")
            guard menu.surface.focused == 5 else { throw GalleryError.failed("Arrow through issue menu separator") }
            try key("@s")
            guard menu.surface.focused == 5 else { throw GalleryError.failed("Typeahead matched the static heading") }
            let row = menu.surface.visibleRowBounds(2)
            let point = menu.surface.convert(CGPoint(x: row.midX, y: row.midY), to: nil)
            view.mouseMoved(with: try pointer(.mouseMoved, at: point))
            guard menu.surface.hovered == 2, menu.surface.focused == 5 else { throw GalleryError.failed("Menu hover") }
            try key("@down")
            guard menu.surface.focused == 3, menu.surface.hovered == nil else {
                throw GalleryError.failed("Arrow did not continue from the hovered issue status")
            }
            try key("@escape")
            guard view.activeMenu == nil, scene.focused?.id == trigger.id,
                !rows[1].accessibilityPerformPress()
            else { throw GalleryError.failed("Issue menu Escape and stale accessibility item") }
        }

        try key("@down")
        for name in ["@i", "@n", "@space", "@p"] { try key(name) }
        guard let prefixed = view.activeMenu, prefixed.surface.focused == 3, prefixed.options[3].title == "In progress"
        else { throw GalleryError.failed("Space did not extend the type-to-select prefix") }
        try save("Menu typeahead")
        try key("@enter")
        guard view.activeMenu == nil, scene.state.selection == 2, scene.focused?.id == trigger.id else {
            throw GalleryError.failed("Return did not commit the matched status")
        }
        try key("@down")
        try key("@d")
        try key("@space")
        guard view.activeMenu == nil, scene.state.selection == 3, scene.focused?.id == trigger.id,
            scene.items.contains(where: { $0.type == .text && $0.title == "Done" })
        else { throw GalleryError.failed("Keyboard updates the issue status and returns focus") }
        try choose(trigger, "Copy code")
        guard view.clipboard.string(forType: .string) == "HAU-128", scene.state.notice == 1,
            scene.items.contains(where: { $0.type == .text && $0.title == "HAU-128 copied" })
        else { throw GalleryError.failed("Issue code clipboard and confirmation") }
        try save("Issue code copied")

        try click(trigger)
        guard let rows = view.activeMenu?.accessibility?.element.accessibilityChildren() as? [NSAccessibilityElement],
            rows.first(where: { $0.accessibilityLabel() == "Done" })?.isAccessibilitySelected() == true,
            rows.last?.accessibilityPerformPress() == true,
            view.clipboard.string(forType: .string) == "https://haus.chat/s/dev/issues/HAU-128",
            scene.state.notice == 2, scene.focused?.id == trigger.id,
            scene.items.contains(where: { $0.type == .text && $0.title == "Link copied" })
        else { throw GalleryError.failed("Accessible copy link and persisted issue status") }
        try save("Issue link copied")
        let deadline = Date().addingTimeInterval(5)
        while scene.state.notice != 0, Date() < deadline {
            RunLoop.main.run(mode: .default, before: deadline)
        }
        guard scene.state.notice == 0 else { throw GalleryError.failed("Issue copy confirmation did not expire") }
        print("Verified Issue menu headings, divider, keyboard, accessibility, clipboard and confirmation expiry")
    }
}
