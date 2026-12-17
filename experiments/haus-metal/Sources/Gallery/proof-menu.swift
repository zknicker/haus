import AppKit

extension Proof {
    func clickMenuRow(_ menu: GalleryMenu, _ index: Int) throws {
        let row = menu.surface.visibleRowBounds(index)
        let point = view.convert(CGPoint(x: row.midX, y: row.midY), from: menu.surface)
        try pointerClick(at: point)
    }

    func checkAnchoredMenus() throws {
        try open("Select & menus", "Inline")
        let picker = try find("Choose Project")
        let original = scene.state.project
        for mode in [scene.light, 1 - scene.light] {
            if scene.light != mode { try press("Change theme") }
            try click(picker)
            guard let menu = view.activeMenu, menu.surface.isSelection,
                menu.surface.focused == Int(original),
                view.elements[picker.id]?.isAccessibilityExpanded() == true,
                let accessibility = menu.accessibility?.element,
                accessibility.accessibilityRole() == .menu,
                let rows = accessibility.accessibilityChildren() as? [NSAccessibilityElement],
                rows.count == 4, rows[Int(original)].isAccessibilitySelected(),
                let disabled = rows.last, !disabled.isAccessibilityEnabled(),
                !disabled.accessibilityPerformPress()
            else { throw GalleryError.failed("Open inline select and its accessible options") }
            let panel = view.convert(menu.surface.panel, from: menu.surface)
            guard view.bounds.contains(panel), panel.minY >= picker.bounds.maxY,
                panel.maxX == picker.bounds.maxX
            else { throw GalleryError.failed("Inline select placement") }
            try save(mode == 0 ? "Inline select-dark" : "Inline select-light")
            try clickMenuRow(menu, 3)
            guard view.activeMenu === menu, scene.state.project == original else {
                throw GalleryError.failed("Disabled inline choice accepted pointer input")
            }
            try key("@end")
            guard menu.surface.focused == 2, menu.surface.showsFocus else {
                throw GalleryError.failed("Keyboard End did not skip the disabled choice")
            }
            try key("@down")
            guard menu.surface.focused == 0 else { throw GalleryError.failed("Menu navigation wrapping") }
            try key("@p")
            guard menu.surface.focused == 1 else { throw GalleryError.failed("Menu typeahead") }
            try key("@escape")
            guard view.activeMenu == nil, scene.focused?.id == picker.id, scene.state.project == original,
                !rows[1].accessibilityPerformPress()
            else { throw GalleryError.failed("Escape focus return and stale option rejection") }
        }

        try key("@down")
        try key("@down")
        try key("@enter")
        guard view.activeMenu == nil, scene.state.project == 1, scene.focused?.id == picker.id,
            view.elements[picker.id]?.accessibilityValue() as? String == "product"
        else { throw GalleryError.failed("Keyboard selection did not update the value and return focus") }
        try choose(picker, "all")
        guard scene.state.project == 2, scene.focused?.id == picker.id else {
            throw GalleryError.failed("Pointer selection did not update the value and return focus")
        }
        try click(picker)
        try pointerClick(at: CGPoint(x: 4, y: 4))
        guard view.activeMenu == nil, scene.focused?.id == picker.id, scene.state.project == 2 else {
            throw GalleryError.failed("Outside click did not dismiss without committing")
        }

        try open("Context menus")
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
            try key("@escape")
            guard view.activeMenu == nil, scene.focused?.id == trigger.id,
                !rows[1].accessibilityPerformPress()
            else { throw GalleryError.failed("Issue menu Escape and stale accessibility item") }
        }

        try key("@down")
        try key("@d")
        try key("@enter")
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
