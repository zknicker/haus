import AppKit

/// Single-select radio and segmented groups: one Tab stop, arrows and Home/End in visible order.
extension GalleryView {
    func isChoice(_ item: Command) -> Bool {
        item.semanticRole == .segment || (item.semanticRole == .radio && item.action != .tint)
    }

    /// The adjacent controls with the same action that share the radio role, in drawn order.
    func choiceGroup(of item: Command) -> [Command] {
        let controls = scene.controls
        guard isChoice(item), let start = controls.firstIndex(where: { $0.id == item.id }) else { return [] }
        let same = { (c: Command) in c.action == item.action && c.semanticRole == item.semanticRole && self.isChoice(c) }
        var lower = start
        while lower > 0, same(controls[lower - 1]) { lower -= 1 }
        var upper = start
        while upper + 1 < controls.count, same(controls[upper + 1]) { upper += 1 }
        return Array(controls[lower...upper])
    }

    /// Focus stays on its member. Otherwise the selected member, else the first, takes the Tab stop.
    func isChoiceTabStop(_ item: Command) -> Bool {
        let group = choiceGroup(of: item)
        let entry = group.first { $0.id == scene.focus } ?? group.first { $0.selected != 0 } ?? group.first
        return entry?.id == item.id
    }

    func handleChoiceKey(_ event: NSEvent) -> Bool {
        guard event.modifierFlags.intersection([.command, .control, .option, .shift]).isEmpty,
            let focused = scene.focused, isChoice(focused)
        else { return false }
        let group = choiceGroup(of: focused)
        guard let i = group.firstIndex(where: { $0.id == focused.id }) else { return false }
        if focused.semanticRole == .segment {
            // A segment moves focus only. Space or Return commits. Other movement keys do nothing.
            switch event.keyCode {
            case 123: focus(group[max(i - 1, 0)])
            case 124: focus(group[min(i + 1, group.count - 1)])
            case 115, 119, 125, 126: break
            default: return false
            }
            return true
        }
        let next: Int
        switch event.keyCode {
        case 115: next = 0
        case 119: next = group.count - 1
        case 123, 126: next = (i - 1 + group.count) % group.count
        case 124, 125: next = (i + 1) % group.count
        default: return false
        }
        // Activation of a radio already focuses it. Focus only when a path left it behind.
        activate(group[next])
        if scene.focus != group[next].id { focus(scene.controls.first { $0.id == group[next].id }) }
        return true
    }

    /// Home and End select the first or last tab and keep focus on it.
    func handleTabEdgeKey(_ event: NSEvent) -> Bool {
        guard [115, 119].contains(event.keyCode), event.modifierFlags.intersection([.command, .option, .control, .shift]).isEmpty,
            let focused = scene.focused, focused.semanticRole == .tab else { return false }
        let tabs = scene.controls.filter { $0.semanticRole == .tab && $0.action == focused.action }
        if let edge = event.keyCode == 115 ? tabs.first : tabs.last {
            activate(edge)
            focus(edge)
        }
        return true
    }

    /// Arrow fallback for tabs, rows, movable rows and tint swatches. Radios use `handleChoiceKey`.
    func moveWithinGroup(from focused: Command?, step: Int) {
        let controls = scene.controls
        let group = controls.filter {
            $0.action == (focused?.action ?? .variant) && $0.semanticRole == (focused?.semanticRole ?? .tab)
        }
        if let focused, ![ControlRole.tab, .radio, .row, .movable].contains(focused.semanticRole) { return }
        guard
            let i = group.firstIndex(where: {
                $0.id == focused?.id || (focused == nil && $0.value == scene.state.variant)
            })
        else { return }
        let next = group[(i + step + group.count) % group.count]
        if ![ControlRole.row, .movable].contains(next.semanticRole) { activate(next) }
        if focused != nil { focus(next) }
    }
}
