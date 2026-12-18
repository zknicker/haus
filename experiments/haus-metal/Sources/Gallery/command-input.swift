import AppKit

extension Scene {
    var ownsCommandInput: Bool { controls.contains { $0.action == .edit && $0.value == Input.command.rawValue } }

    func matchingCandidates(_ query: String) -> Int32 {
        var matches: Int32 = 0
        for item in items
        where item.type == .candidate && (query.isEmpty || item.title.localizedCaseInsensitiveContains(query)) {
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
        guard !rows.isEmpty else { return }
        let next = rows.firstIndex { $0.selected != 0 }
            .map { ($0 + step + rows.count) % rows.count } ?? (step > 0 ? 0 : rows.count - 1)
        scene.send(.order, rows[next].value)
    }

    /// Runs the highlighted result, else the first match. No match consumes Return.
    static func commit(in host: GalleryView) {
        let rows = results(host.scene)
        guard let row = rows.first(where: { $0.selected != 0 }) ?? rows.first else { return }
        host.activate(row)
    }

    /// Called by updateAccessibility after `elements` is current, so it never links a stale row.
    static func link(in host: GalleryView) {
        let editor = host.field.editor
        let rows = results(host.scene)
        let selected = rows.first { $0.selected != 0 }.flatMap { host.elements[$0.id] }
        editor.setAccessibilityRole(.comboBox)
        editor.setAccessibilityExpanded(!rows.isEmpty)
        editor.setAccessibilityLinkedUIElements(selected.map { [$0] as [Any] })
    }
}
