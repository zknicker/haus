import AppKit

extension GalleryView {
    private var driveTree: Bool {
        scene.current.title == "Drive" && scene.state.variant == 0 && !scene.modal
    }
    private var fileSelection: Bool { scene.current.title == "File actions" && scene.state.variant == 0 }
    private var nodes: [Command] { scene.controls.filter { $0.action == .select && $0.semanticRole == .row } }
    private var toolbar: [Command] {
        scene.controls.filter { $0.semanticRole == .button && ($0.action == .panel || $0.action == .flag) }
    }

    // The tree and toolbar each contribute one Tab stop. Disclosure buttons remain AX actions.
    func driveTabStop(_ item: Command) -> Bool? {
        if item.semanticRole == .disclosure, item.action == .flag, driveTree { return false }
        if item.semanticRole == .row, item.action == .select, driveTree {
            let rows = nodes
            let entry = rows.first { $0.id == scene.focus } ?? rows.first { $0.selected != 0 } ?? rows.first
            return entry?.id == item.id
        }
        if item.semanticRole == .button, [.panel, .flag].contains(item.action), fileSelection, !scene.modal {
            return (toolbar.first { $0.id == scene.focus } ?? toolbar.first)?.id == item.id
        }
        return nil
    }

    func handleDriveAction(_ item: Command, from origin: Command?) -> Bool {
        if driveTree {
            switch item.action {
            case .select:
                if let caret = disclosure(item), caret.selected == 0 { scene.send(caret) }
                scene.send(item)
                focus(item)
            case .flag:
                renderer.toggle(item, in: scene, reduceMotion: !scene.motionEnabled)
                scene.send(item)
                focus(item.semanticRole == .disclosure ? nodes.first { $0.value == item.value }
                    : scene.controls.first { $0.action == .flag && $0.semanticRole == .button })
            case .order:
                scene.send(item)
                focus(scene.controls.first { $0.action == .order && $0.semanticRole == .row }
                    ?? nodes.first { $0.selected != 0 } ?? nodes.first)
            case .panel:
                if let origin, origin.action == .select { scene.send(origin) }
                return false
            default: return false
            }
            return true
        }
        guard fileSelection else { return false }
        switch item.action {
        case .flag:
            scene.send(item)
            focus(item.semanticRole == .check ? item : firstFile)
            announce("\(scene.state.flags.nonzeroBitCount) selected")
        case .panel where scene.modal && item.value != 0:
            // Changing the destination stays in one dialog. Escape always cancels the move.
            scene.send(item)
            focus(scene.controls.first { $0.semanticRole == .link || $0.semanticRole == .row })
        case .select where scene.modal:
            let count = scene.state.flags.nonzeroBitCount
            scene.send(.flag, scene.state.flags)
            scene.send(item)
            dismissAll()
            focus(firstFile)
            announce(count == 1 ? "Moved 1 item" : "Moved \(count) items")
        case .trigger:
            if scene.state.flags != 0 { scene.send(.flag, scene.state.flags) }
            scene.send(item)
            focus(firstFile)
        default: return false
        }
        return true
    }

    private var firstFile: Command? {
        scene.controls.first { $0.semanticRole == .check } ?? scene.controls.first { $0.action == .trigger }
    }

    func handleDriveKey(_ event: NSEvent) -> Bool {
        guard let item = scene.focused,
            event.modifierFlags.intersection([.command, .control, .option, .shift]).isEmpty else { return false }
        if driveTree && item.action == .select { return treeKey(event.keyCode, item) }
        guard fileSelection, !scene.modal else { return false }
        let buttons = toolbar
        let inBar = buttons.contains { $0.id == item.id }
        guard inBar || item.semanticRole == .check else { return false }
        if event.keyCode == 53, let clear = buttons.first(where: { $0.action == .flag }) {
            activate(clear)
            return true
        }
        let keys: [UInt16] = inBar ? [123, 124] : [126, 125]
        let items = inBar ? buttons : scene.controls.filter { $0.semanticRole == .check }
        guard keys.contains(event.keyCode), let index = items.firstIndex(where: { $0.id == item.id }) else { return false }
        let next = index + (event.keyCode == keys[0] ? -1 : 1)
        if items.indices.contains(next) { focus(items[next]) }
        return true
    }

    private func disclosure(_ row: Command) -> Command? {
        scene.controls.first { $0.semanticRole == .disclosure && $0.value == row.value }
    }

    private func treeKey(_ key: UInt16, _ item: Command) -> Bool {
        let rows = nodes
        guard let i = rows.firstIndex(where: { $0.id == item.id }) else { return false }
        let next: Int
        switch key {
        case 115: next = 0
        case 119: next = rows.count - 1
        case 125, 126: next = i + (key == 125 ? 1 : -1)
        case 123, 124:
            if let caret = disclosure(item), (key == 124) == (caret.selected == 0) {
                activate(caret)
                return true
            }
            if key == 123 {
                if let parent = rows[..<i].last(where: { $0.bounds.minX < item.bounds.minX }) { focus(parent) }
                return true
            }
            guard disclosure(item) != nil else { return true }
            next = i + 1
        default: return false
        }
        if rows.indices.contains(next) {
            let row = rows[next]
            // File focus opens the preview. Folders only open on an explicit press.
            if disclosure(row) == nil { activate(row) } else { focus(row) }
        }
        return true
    }
}
