import AppKit

extension Proof {
    // Both flows type into the native text editor and press the real Clear button.
    func reviewSearch(measure: (String, CGRect) -> Void) throws {
        func capture(_ name: String, _ bounds: CGRect, padding: CGFloat) throws {
            measure(name, bounds)
            try save(name, crop: bounds.insetBy(dx: -padding, dy: -padding))
        }
        func rows() -> [String] {
            scene.controls.filter { $0.action == .select && $0.semanticRole == .row }.map(\.title)
        }
        func shows(_ text: String) -> Bool { scene.items.contains { $0.type == .text && $0.title == text } }
        var hasClear: Bool { scene.controls.contains { $0.title == "Clear search" } }
        let editor = view.field.editor

        try open("Search & commands", "Command")
        try click(find("Search or run a command…"))
        try insert("Drive", editor: editor)
        let command = try find("Search or run a command…")
        let card = scene.items.filter { $0.type == .card && $0.bounds.contains(command.bounds) }
            .min { $0.bounds.width * $0.bounds.height < $1.bounds.width * $1.bounds.height }
        guard scene.draft == "Drive", rows() == ["Drive"], scene.state.selection == 0, let card else {
            throw GalleryError.failed("Command search must filter to Drive before Return")
        }
        try capture("command-search", card.bounds, padding: 20)
        try key("@down")
        guard view.window?.firstResponder === editor, scene.draft == "Drive", scene.state.selection == 0,
            let drive = scene.controls.first(where: { $0.title == "Drive" && $0.action == .select }),
            drive.selected != 0 || scene.focused?.id == drive.id
        else {
            throw GalleryError.failed("Down must highlight Drive, keep the field focused and not run it")
        }
        try key("@escape")
        guard scene.draft.isEmpty, editor.string.isEmpty, rows().count == 5, scene.focused?.action == .edit else {
            throw GalleryError.failed("Escape must clear the command search")
        }

        try open("Chat search")
        guard shows("Search this Server"), !hasClear else {
            throw GalleryError.failed("Chat search must start empty without Clear")
        }
        try click(find("Search messages"))
        try insert("novanotfound", editor: editor)
        guard scene.draft == "novanotfound", shows("No results"), !shows("Search this Server"), hasClear else {
            throw GalleryError.failed("Chat search must show No results with Clear")
        }
        try capture("chat-search", scene.controlFrame(find("Search messages")).bounds, padding: 12)
        try press("Clear search")
        guard scene.draft.isEmpty, editor.string.isEmpty, view.window?.firstResponder === editor,
            scene.focused?.action == .edit, !hasClear, !shows("No results"), shows("Search this Server")
        else { throw GalleryError.failed("Clear search must empty the field, keep focus and restore the empty state") }
        try capture("chat-search-cleared", scene.controlFrame(find("Search messages")).bounds, padding: 12)
        try reviewProjectFilter(measure: measure)
    }

    private func reviewProjectFilter(measure: (String, CGRect) -> Void) throws {
        try open("Search & commands", "Autocomplete")
        let trigger = try find("Choose a Project")
        let project = scene.state.project
        try click(trigger)
        guard let menu = view.activeMenu, let editor = menu.filter?.field.currentEditor() as? NSTextView else {
            throw GalleryError.failed("Project filter must open with search focus")
        }
        let all = menu.options.filter(\.menuEnabled).map(\.title)
        try insert("absent", editor: editor)
        let panel = view.convert(menu.surface.panel, from: menu.surface)
        guard view.activeMenu === menu, menu.options.filter(\.menuEnabled).map(\.title) == ["New project"],
            panel.minY >= trigger.bounds.maxY || panel.maxY <= trigger.bounds.minY
        else { throw GalleryError.failed("Project filter must keep only New project beside its trigger") }
        measure("project-filter", panel)
        let box = panel.union(trigger.bounds)
        try save("project-filter", crop: CGRect(x: box.minX - 14, y: box.minY - 8, width: box.width + 28, height: box.height + 22))
        try key("@escape")
        guard view.activeMenu === menu, menu.filter?.field.currentEditor() === editor, editor.string.isEmpty,
            view.window?.firstResponder === editor, scene.state.project == project,
            all.count > 1, menu.options.filter(\.menuEnabled).map(\.title) == all
        else { throw GalleryError.failed("First Escape must clear the Project query and keep the same search focused") }
        try key("@escape")
        guard view.activeMenu == nil, !scene.modal, scene.focused?.id == trigger.id, scene.state.project == project
        else { throw GalleryError.failed("Second Escape must close Project filter, keep the Project and focus the trigger") }
    }
}
