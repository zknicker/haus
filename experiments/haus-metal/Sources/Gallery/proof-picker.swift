import AppKit

extension Proof {
    @discardableResult func checkPickers(
        capture: ((String, CGRect, CGRect) throws -> Void)? = nil
    ) throws -> [String] {
        try open("Home composer")
        try press("Start a Task")
        try insert("Keep this task", editor: view.field.editor)
        let trigger = try find("Model")
        try click(trigger)
        guard let model = view.activeMenu, let filter = model.filter,
            let search = filter.field.currentEditor() as? NSTextView,
            let slider = model.effort?.slider, slider.integerValue == 1,
            let rows = model.accessibility?.element.accessibilityChildren() as? [NSAccessibilityElement],
            rows.count == 5, rows[1].isAccessibilitySelected(), !rows[4].isAccessibilityEnabled(),
            !rows[4].accessibilityPerformPress()
        else { throw GalleryError.failed("Grouped models, search focus, selected model, effort and disconnected account") }
        let names = model.options.filter { $0.action == .model }.map(\.title)
        let panel = view.convert(model.surface.panel, from: model.surface)
        guard panel.maxY <= trigger.bounds.minY, panel.maxX == trigger.bounds.maxX else {
            throw GalleryError.failed("Model picker must prefer top end")
        }
        try capture?("model", panel, trigger.bounds)
        try insert("absent", editor: search)
        guard model.options.isEmpty, model.empty?.stringValue.contains("No models match") == true,
            model.surface.visibleRows.isEmpty, !rows[2].accessibilityPerformPress(),
            view.convert(model.surface.panel, from: model.surface) == panel
        else { throw GalleryError.failed("Model search kept stale choices or moved the effort slider") }
        try capture?("model-empty", panel, trigger.bounds)
        try key("@enter")
        guard view.activeMenu === model else { throw GalleryError.failed("Empty model result accepted Return") }
        search.selectAll(nil)
        try insert("claude", editor: search)
        guard model.options.map(\.title) == ["Claude", "Opus"], model.surface.focused == nil else {
            throw GalleryError.failed("Provider search or disconnected model") }
        search.selectAll(nil)
        try insert("terra", editor: search)
        try key("@down")
        try key("@enter")
        guard scene.state.model == 1, scene.focused?.id == trigger.id, view.activeMenu == nil,
            scene.draft == "Keep this task" else { throw GalleryError.failed("Choose a model without changing the prompt") }
        try click(trigger)
        guard let next = view.activeMenu, next.filter?.field.stringValue == "",
            let effort = next.effort?.slider, effort.maxValue == 4
        else { throw GalleryError.failed("Terra offers five effort levels") }
        try key("@tab")
        guard view.window?.firstResponder === effort else { throw GalleryError.failed("Tab to effort") }
        try key("@right")
        guard scene.state.effort == 2, effort.accessibilityValueDescription() == "High" else {
            throw GalleryError.failed("Effort did not follow keyboard input")
        }
        guard effort.accessibilityPerformIncrement(), scene.state.effort == 3,
            effort.accessibilityPerformDecrement(), scene.state.effort == 2
        else { throw GalleryError.failed("Effort accessibility adjustment") }
        try key("@escape")
        guard view.activeMenu == nil, scene.focused?.id == trigger.id, scene.draft == "Keep this task"
        else { throw GalleryError.failed("Return from effort to Model") }
        try choose(trigger, "GPT-5.6 Sol")
        guard scene.state.model == 0, scene.state.effort == 2 else { throw GalleryError.failed("Preserve supported effort") }
        try checkHomeNativePickers()
        try checkProjectSearch()
        return names
    }

    private func checkHomeNativePickers() throws {
        try open("Home composer")
        let device = try find("Device")
        let project = try find("Project")
        let model = try find("Model")
        guard let picker = view.nativePickers[device.id], let cell = picker.cell,
            let projectPicker = view.nativePickers[project.id], let projectCell = projectPicker.cell,
            let menu = picker.menu, menu.items.map(\.title) == ["Development Mac", "Studio Mac", "MacBook Pro", "Cloud"],
            menu.items.allSatisfy(\.isEnabled), cell.accessibilityRole() == .popUpButton,
            cell.accessibilityLabel() == "Device", cell.accessibilityValue() as? String == "Development Mac",
            view.accessibilityChildren()?.filter({ ($0 as AnyObject) === cell }).count == 1,
            view.elements[device.id] == nil, view.contextMenu(for: device) == nil
        else { throw GalleryError.failed("Home Device menu and native accessibility owner") }

        try press("Start a Task")
        try insert("Keep this draft", editor: view.field.editor)
        try click(device)
        guard view.window?.firstResponder === picker, view.activeMenu == nil else {
            throw GalleryError.failed("Home Device native focus")
        }
        try key("@tab")
        guard scene.focused?.id == model.id, view.window?.firstResponder === view else {
            throw GalleryError.failed("Tab from Device to Model")
        }
        try key("@back")
        guard scene.focusRing == device.id, view.window?.firstResponder === picker else {
            throw GalleryError.failed("Shift-Tab from Model to Device")
        }
        try click(model)
        guard view.activeMenu != nil, !cell.isAccessibilityEnabled(), !projectCell.isAccessibilityEnabled(),
            view.accessibilityChildren()?.contains(where: { ($0 as AnyObject) === cell }) == false
        else { throw GalleryError.failed("Home popups remained accessible beneath Model") }
        try key("@escape")
        guard view.nativePickers[device.id] === picker, view.nativePickers[project.id] === projectPicker,
            cell.isAccessibilityEnabled(), projectCell.isAccessibilityEnabled()
        else { throw GalleryError.failed("Escape did not restore the Home popups") }

        try choose(device, "MacBook Pro")
        guard scene.state.device == 2, scene.state.project == 0, scene.draft == "Keep this draft",
            cell.accessibilityValue() as? String == "MacBook Pro", view.window?.firstResponder === picker
        else { throw GalleryError.failed("Home Device selection, focus and draft") }

        try open("Select & menus", "Device")
        guard picker.superview == nil, projectPicker.superview == nil,
            !cell.isAccessibilityEnabled(), !projectCell.isAccessibilityEnabled(),
            let stale = menu.item(withTitle: "Cloud")
        else { throw GalleryError.failed("Home popups survived leaving the story") }
        menu.performActionForItem(at: menu.index(of: stale))
        guard scene.state.device == 0 else { throw GalleryError.failed("A retired Device menu changed the story") }
        try press("Choose Device")
        guard let standalone = view.activeMenu, standalone.surface.isSelection else {
            throw GalleryError.failed("Standalone Device menu must remain anchored")
        }
        try key("@escape")
    }

    private func checkProjectSearch() throws {
        try open("Search & commands", "Autocomplete")
        let trigger = try find("Choose a Project")
        try click(trigger)
        guard let menu = view.activeMenu, let editor = menu.filter?.field.currentEditor() as? NSTextView else {
            throw GalleryError.failed("Focus Project search")
        }
        try insert("PLAN", editor: editor)
        guard menu.options.filter(\.menuEnabled).map(\.title) == ["planning", "New project"],
            let matches = menu.accessibility?.element.accessibilityChildren() as? [NSAccessibilityElement],
            matches.first?.accessibilityPerformPress() == true, scene.state.project == 3,
            scene.focused?.id == trigger.id else { throw GalleryError.failed("Search and choose a Project") }
        try click(trigger)
        func lit(_ menu: GalleryMenu) -> String? { menu.surface.focused.map { menu.options[$0].title } }
        guard let typed = view.activeMenu, let live = typed.filter?.field.currentEditor() as? NSTextView,
            lit(typed) == "planning" else { throw GalleryError.failed("Reopen Project search on the chosen Project") }
        try insert("a", editor: live)
        try key("@down")
        guard lit(typed) == "planning", view.window?.firstResponder === live else {
            throw GalleryError.failed("Arrow keeps search focus")
        }
        try insert("u", editor: live)
        guard typed.options.filter(\.menuEnabled).map(\.title) == ["automations", "New project"],
            lit(typed) == "automations", view.window?.firstResponder === live
        else { throw GalleryError.failed("Keep typing after arrows") }
        live.selectAll(nil)
        try insert("", editor: live)
        guard lit(typed) == "planning" else { throw GalleryError.failed("Empty search returns to the chosen Project") }
        try insert("a", editor: live)
        guard let target = typed.options.firstIndex(where: { $0.title == "automations" }),
            let first = typed.surface.focused, first != target
        else { throw GalleryError.failed("Project search must highlight a row other than automations") }
        let row = typed.surface.visibleRowBounds(target)
        let point = typed.surface.convert(CGPoint(x: row.midX, y: row.midY), to: nil)
        view.mouseMoved(with: try pointer(.mouseMoved, at: point))
        guard typed.surface.hovered == target, typed.surface.focused == first else {
            throw GalleryError.failed("Filtered menu hover")
        }
        try key("@enter")
        guard scene.state.project == 4, view.activeMenu == nil, scene.focused?.id == trigger.id else {
            throw GalleryError.failed("Return chooses the hovered Project in a filtered menu")
        }
        try click(trigger)
        try key("@escape")
        guard view.activeMenu == nil, scene.focused?.id == trigger.id, scene.state.project == 4 else {
            throw GalleryError.failed("Escape closes Project search and returns focus")
        }
        try click(trigger)
        guard let new = view.activeMenu?.filter?.field.currentEditor() as? NSTextView else {
            throw GalleryError.failed("Reopen Project search")
        }
        try insert("absent", editor: new)
        try key("@enter")
        guard scene.modal, scene.focused?.title == "Project name" else { throw GalleryError.failed("Create from no matches") }
        try key("@escape")
        guard !scene.modal, scene.focused?.id == trigger.id, scene.state.project == 4 else {
            throw GalleryError.failed("Cancel creation and retain the selected Project")
        }
    }
}
