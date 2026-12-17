import AppKit

extension Command {
    var isPortrait: Bool { type == .readout && semanticRole == .status && action == .peek }

    // Item actions use one-based keys. Rows use the underlying file index.
    var collectionIndex: Int32? {
        if semanticRole == .row && action == .select { return value }
        if semanticRole == .popup && action == .menu && value > 0 { return value - 1 }
        return nil
    }
}

extension Scene {
    func portrait(at point: CGPoint) -> Command? {
        guard current.title == "Avatars & badges" else { return nil }
        return accessibleItems.last { $0.isPortrait && $0.bounds.contains(point) }
    }

    var portraitGroup: (label: String, bounds: CGRect)? {
        guard current.title == "Avatars & badges" else { return nil }
        let portraits = accessibleItems.filter(\.isPortrait)
        let names = portraits.map(\.title).joined(separator: ", ")
        let bounds = portraits.reduce(CGRect.null) { $0.union($1.bounds) }
        return (state.variant == 1 ? "Captains with access: \(names)" : "Captain", bounds)
    }

    func accessibilityText(_ control: Command) -> String {
        if control.type == .value, control.title == "count", current.title == "Avatars & badges" {
            return "\(control.value) unread"
        }
        return text(control)
    }
}

extension GalleryView {
    private var fileCollection: Bool {
        scene.current.title == "Data grid" || (scene.current.title == "Cards" && scene.state.variant == 2)
    }
    private var fileRows: [Command] {
        scene.controls.filter { $0.semanticRole == .row && $0.action == .select }
    }

    func configureCollectionAccessibility(_ child: AccessibleControl, _ item: Command) {
        if item.isPortrait {
            child.setAccessibilityRole(.image)
            child.setAccessibilityValue(nil)
        } else if item.semanticRole == .slider, scene.current.title == "Avatars & badges" {
            child.setAccessibilityValueDescription("\(item.value) unread")
        } else if item.action == .trigger, scene.current.title == "Data grid" {
            child.setAccessibilityValueDescription(scene.state.trigger == 0 ? "Ascending" : "Descending")
        }
    }

    func collectionTabStop(_ item: Command) -> Bool? {
        guard let index = item.collectionIndex, fileCollection else { return nil }
        let rows = fileRows
        let entry = scene.focused?.collectionIndex ?? rows.first { $0.selected != 0 }?.value ?? rows.first?.value
        return index == entry
    }

    func handleCollectionAction(_ item: Command) -> Bool {
        if item.action == .amount, item.semanticRole == .button, scene.current.title == "Avatars & badges" {
            scene.send(item)
            focus(scene.controls.first { $0.id == item.id })
            announce("\(scene.state.amount) unread")
            return true
        }
        guard fileCollection, !scene.modal else { return false }
        switch item.action {
        case .select:
            scene.send(item)
            focus(fileRows.first { $0.selected != 0 })
        case .step:
            scene.send(item)
            focus(fileRows.first { $0.selected != 0 } ?? fileRows.first)
            announce("Page \(scene.state.step + 1)")
        case .trigger:
            scene.send(item)
            focus(scene.controls.first { $0.id == item.id })
            announce(scene.state.trigger == 0 ? "Name ascending" : "Name descending")
        default: return false
        }
        return true
    }

    func handleCollectionKey(_ event: NSEvent) -> Bool {
        guard let item = scene.focused, let index = item.collectionIndex, fileCollection,
            event.modifierFlags.intersection([.command, .control, .option, .shift]).isEmpty else { return false }
        let rows = fileRows
        guard let i = rows.firstIndex(where: { $0.value == index }) else { return false }
        if item.action == .menu {
            guard event.keyCode == 123 else { return false }
            focus(rows[i])
            return true
        }
        if event.keyCode == 124,
            let actions = scene.controls.first(where: { $0.action == .menu && $0.collectionIndex == index })
        {
            focus(actions)
            return true
        }
        let next: Int
        switch event.keyCode {
        case 115: next = 0
        case 119: next = rows.count - 1
        case 123, 124, 125, 126: next = i + ([124, 125].contains(event.keyCode) ? 1 : -1)
        default: return false
        }
        if rows.indices.contains(next) { focus(rows[next]) }
        return true
    }
}
