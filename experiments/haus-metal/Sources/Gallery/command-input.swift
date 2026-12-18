import AppKit

extension Scene {
    var ownsCommandInput: Bool { controls.contains { $0.action == .edit && $0.value == Input.command.rawValue } }

    func matchingCandidates(_ query: String) -> Int32 {
        var matches: Int32 = 0
        for item in items where item.type == .candidate && KitCommandSearch.matches(item.title, query: query) {
            matches |= 1 << item.value
        }
        return matches
    }
}

/// Keyboard results for Input.command. The editor stays first responder; `state.order` is the
/// highlighted row (1-based, 0 none) and Scene.edit clears it on every query change.
@MainActor enum CommandInput {
    static func results(_ scene: Scene) -> [Command] {
        scene.controls.filter { $0.action == .select && $0.semanticRole == .row }
    }

    static func move(_ step: Int, in host: GalleryView) {
        let scene = host.scene
        let rows = results(scene)
        let current = rows.firstIndex { $0.selected != 0 }
        guard let next = KitCommandSearch.step(step, from: current, count: rows.count) else { return }
        scene.send(.order, rows[next].value)
    }

    static func commit(in host: GalleryView) {
        let rows = results(host.scene)
        let current = rows.firstIndex { $0.selected != 0 }
        guard let row = KitCommandSearch.commit(highlighted: current, count: rows.count) else { return }
        host.activate(rows[row])
    }

    /// The first Escape clears the query or highlight, the next one closes.
    static func escape(in host: GalleryView) {
        let scene = host.scene
        let moved = scene.state.order != 0 || scene.state.selection != 0
        switch KitCommandSearch.escape(query: scene.draft, moved: moved) {
        case .clear: scene.edit("")
        case .close: host.cancelOperation(nil)
        }
    }

    /// Called by updateAccessibility after `elements` is current, so it never links a stale row.
    static func link(in host: GalleryView) {
        let rows = results(host.scene)
        let selected = rows.first { $0.selected != 0 }.flatMap { host.elements[$0.id] }
        KitCommandSearch.link(host.field.editor, rows: rows.count, selected: selected)
    }
}
