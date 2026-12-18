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
    }
}
