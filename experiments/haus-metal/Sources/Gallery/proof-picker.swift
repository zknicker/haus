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
        try checkProjectSearch()
        return names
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
        guard let new = view.activeMenu?.filter?.field.currentEditor() as? NSTextView else {
            throw GalleryError.failed("Reopen Project search")
        }
        try insert("absent", editor: new)
        try key("@enter")
        guard scene.modal, scene.focused?.title == "Project name" else { throw GalleryError.failed("Create from no matches") }
        try key("@escape")
        guard !scene.modal, scene.focused?.id == trigger.id, scene.state.project == 3 else {
            throw GalleryError.failed("Cancel creation and retain the selected Project")
        }
    }
}
