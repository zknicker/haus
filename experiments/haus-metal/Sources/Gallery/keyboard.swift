import AppKit

extension GalleryView {
    func refreshFocus() {
        if window?.isVisible == true { draw() }
        updateAccessibility()
    }

    func focus(_ item: Command?) {
        scene.focus = item?.id
        preview(item)
        if let item, let text = readable[item.id]?.documentView {
            window?.makeFirstResponder(text)
            refreshFocus()
            return
        }
        switch item?.action {
        case .edit: window?.makeFirstResponder(field.editor)
        case .search: window?.makeFirstResponder(finder.editor)
        case .date: window?.makeFirstResponder(datePicker)
        case .color: window?.makeFirstResponder(colorWell)
        default: window?.makeFirstResponder(self)
        }
        refreshFocus()
    }

    func moveFocus(backwards: Bool) {
        let controls = scene.controls.filter { item in
            switch item.semanticRole {
            case .tab, .radio: return item.selected != 0 || item.id == scene.focus
            case .gridCell:
                let entry =
                    scene.focused?.semanticRole == .gridCell
                    ? scene.focused : scene.controls.first { $0.semanticRole == .gridCell }
                return entry?.id == item.id
            case .row where item.action == .open:
                let rows = scene.visiblePages
                let entry = rows.first { $0.selected != 0 } ?? rows.first
                return entry?.id == item.id || item.id == scene.focus
            default: return true
            }
        }
        guard !controls.isEmpty else { return }
        let i = controls.firstIndex { $0.id == scene.focus } ?? (backwards ? 0 : -1)
        focus(controls[(i + (backwards ? -1 : 1) + controls.count) % controls.count])
    }

    func selectPage(_ page: Command) {
        scene.send(page)
        focus(scene.visiblePages.first { $0.value == page.value })
    }

    func activate(_ item: Command, from origin: Command? = nil) {
        switch item.action {
        case .open: selectPage(item)
        case .edit, .date, .search, .color: focus(item)
        case .menu: showMenu(for: item)
        case .copy: copyValue(item.value, owner: item)
        default:
            let wasModal = scene.modal
            let hadEditor = scene.controls.contains { $0.action == .edit }
            scene.send(item)
            if !wasModal && scene.modal {
                returnFocus = (origin ?? item).id
                focus(scene.controls.first)
            } else if wasModal && !scene.modal {
                restoreFocus()
            } else if !hadEditor || [.reply, .clear, .submit].contains(item.action),
                let editor = scene.controls.first(where: { $0.action == .edit })
            {
                focus(editor)
            }
        }
    }

    private func restoreFocus() {
        let target = scene.controls.first { $0.id == returnFocus }
        returnFocus = nil
        focus(target)
    }

    func lift(_ item: Command) {
        scene.send(.lift, item.value)
        focus(item)
        announce("Picked up \(item.title). Use arrow keys to move, Space to drop, Escape to cancel.")
    }

    func finishMove(cancel: Bool) {
        guard scene.state.sorting.lifted >= 0 else { return }
        let name = scene.focused?.title ?? "Row"
        scene.send(cancel ? .cancel : .drop)
        announce(cancel ? "Cancelled moving \(name)" : "Dropped \(name)")
    }

    func announce(_ text: String) {
        guard let window, window.isVisible else { return }
        NSAccessibility.post(
            element: window, notification: .announcementRequested,
            userInfo: [.announcement: text, .priority: NSAccessibilityPriorityLevel.medium.rawValue])
    }

    override func cancelOperation(_ sender: Any?) {
        if scene.state.sorting.lifted >= 0 {
            finishMove(cancel: true)
            return
        }
        if let search = scene.controls.first(where: { $0.action == .edit && $0.semanticRole == .search }),
            !scene.draft.isEmpty, !scene.modal
        {
            scene.edit("")
            focus(search)
        } else if scene.state.panel != 0 {
            scene.send(.panel)
            restoreFocus()
        } else {
            focus(nil)
        }
    }

    override func keyDown(with event: NSEvent) {
        let focused = scene.focused
        if event.modifierFlags.intersection([.command, .control, .option]).isEmpty,
            let key = event.characters, let index = Int32(key),
            let choice = scene.controls.first(where: { $0.action == .answer && $0.value == index })
        {
            activate(choice)
            return
        }
        if let focused, focused.semanticRole == .movable {
            let lifted = scene.state.sorting.lifted >= 0
            if event.keyCode == 49 {
                if lifted { finishMove(cancel: false) } else { lift(focused) }
                return
            }
            if lifted {
                if [125, 126].contains(event.keyCode) {
                    let rows = scene.controls.filter { $0.semanticRole == .movable }
                    guard let i = rows.firstIndex(where: { $0.id == focused.id }) else { return }
                    let next = i + (event.keyCode == 125 ? 1 : -1)
                    guard rows.indices.contains(next) else { return }
                    scene.send(.move, rows[next].value)
                    announce("\(focused.title), position \(next+1) of \(rows.count)")
                } else {
                    finishMove(cancel: event.keyCode != 36)
                }
                return
            }
        }
        if let focused,
            (event.keyCode == 109 && event.modifierFlags.contains(.shift))
                || (event.keyCode == 36 && event.modifierFlags.contains(.control))
        {
            showMenu(for: focused)
            return
        }
        switch event.keyCode {
        case 48: moveFocus(backwards: event.modifierFlags.contains(.shift))
        case 53: cancelOperation(nil)
        case 36, 49:
            if let focused {
                if !focused.adjustable { activate(focused) }
            } else if !scene.modal {
                scene.send(.pause)
            }
        case 123, 124, 125, 126:
            let step = [124, 125].contains(event.keyCode) ? 1 : -1
            if let focused, focused.semanticRole == .gridCell {
                let cells = scene.controls.filter { $0.semanticRole == .gridCell }
                guard let i = cells.firstIndex(where: { $0.id == focused.id }) else { return }
                let columns = cells.prefix(while: { $0.bounds.minY == cells.first!.bounds.minY }).count
                let next = i + ([125, 126].contains(event.keyCode) ? columns : 1) * step
                if cells.indices.contains(next) { focus(cells[next]) }
            } else if let focused, focused.adjustable {
                scene.adjust(
                    focused,
                    by: Int32(focused.semanticRole == .slider && [125, 126].contains(event.keyCode) ? -step : step))
            } else if let focused, focused.action == .open {
                if let next = scene.adjacentPage(focused, step: step) { selectPage(next) }
            } else {
                let group = scene.controls.filter {
                    $0.action == (focused?.action ?? .variant) && $0.semanticRole == (focused?.semanticRole ?? .tab)
                }
                if let focused, ![ControlRole.tab, .radio, .row, .movable].contains(focused.semanticRole) {
                    return
                }
                guard
                    let i = group.firstIndex(where: {
                        $0.id == focused?.id || (focused == nil && $0.value == scene.state.variant)
                    })
                else { return }
                let next = group[(i + step + group.count) % group.count]
                if ![ControlRole.row, .movable].contains(next.semanticRole) { activate(next) }
                if focused != nil { focus(next) }
            }
        default: super.keyDown(with: event)
        }
    }
}
