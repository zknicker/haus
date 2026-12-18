import AppKit

extension GalleryView {
    func refreshFocus() {
        if window?.isVisible == true { draw() }
        updateAccessibility()
    }

    func focus(_ item: Command?, presentsTooltip: Bool = true) {
        if let keyPress, item?.id != keyPress.id { cancelPress() }
        if let item, item.action == .calendarDay { updateCalendarFocus(item.value) }
        scene.focus = item?.id
        preview(item)
        if scene.keyboardNavigation && presentsTooltip { showTooltip(for: item.flatMap { liveControl($0) }, input: .keyboard) }
        if let item, let text = readable[item.id]?.documentView {
            window?.makeFirstResponder(text)
            refreshFocus()
            return
        }
        if focusNativeToggle(item) { return }
        switch item?.action {
        case .nativePicker: if let item, let picker = nativePickers[item.id] { window?.makeFirstResponder(picker) }
        case .edit: if let item { window?.makeFirstResponder(editor(for: item)) }
        case .search: window?.makeFirstResponder(finder.editor)
        case .date: window?.makeFirstResponder(datePicker)
        case .split where item?.isPaneSplitter == true: window?.makeFirstResponder(paneSplitter)
        default: window?.makeFirstResponder(self)
        }
        refreshFocus()
    }

    func moveFocus(backwards: Bool) {
        scene.keyboardNavigation = true
        let focused = scene.focused.map { scene.tagOwner(of: $0) ?? $0 }
        if let liveConversation, liveConversation.enterTranscript(from: focused, backwards: backwards) { return }
        let controls = scene.controls.filter { item in
            if let withinDrive = driveTabStop(item) { return withinDrive }
            if let withinCollection = collectionTabStop(item) { return withinCollection }
            switch item.semanticRole {
            case .button where scene.tagOwner(of: item) != nil: return false
            case .radio where item.action == .tint: return item.id == scene.colorPresetEntry
            case .radio, .segment: return isChoiceTabStop(item)
            case .tab: return item.selected != 0 || item.id == scene.focus
            case .gridCell where item.action == .calendarDay:
                return item.value == scene.state.due_calendar.focused
            case .gridCell:
                let entry =
                    focused?.semanticRole == .gridCell
                    ? focused : scene.controls.first { $0.semanticRole == .gridCell }
                return entry?.id == item.id
            case .row where item.action == .open:
                let rows = scene.visiblePages
                let entry = rows.first { $0.selected != 0 } ?? rows.first
                return entry?.id == item.id || item.id == scene.focus
            default: return true
            }
        }
        guard !controls.isEmpty else { return }
        let i = controls.firstIndex { $0.id == focused?.id } ?? (backwards ? 0 : -1)
        focus(controls[(i + (backwards ? -1 : 1) + controls.count) % controls.count])
    }

    func selectPage(_ page: Command) {
        renderer.finishDisclosure()
        renderer.finishControlMotion()
        scene.send(page)
        focus(scene.visiblePages.first { $0.value == page.value })
    }

    func activate(_ item: Command, from origin: Command? = nil) {
        if item.action == .submit, field.editor.isChatComposer, !field.isHidden,
            !field.editor.canSubmitMessage { return }
        if scene.story == .story27_browser, item.action == .submit {
            browserAddress.commit(in: self)
            return
        }
        if handleTagAction(item, from: origin) { return }
        if handleDriveAction(item, from: origin) { return }
        if handleCollectionAction(item) || toggleReference(item) { return }
        if handleFormAction(item) || handleCalendarAction(item) || handleColorAction(item) { return }
        if handleFeedbackAction(item) || removeAttachment(item) { return }
        renderer.toggle(item, in: scene, reduceMotion: !scene.motionEnabled)
        if item.semanticRole == .message {
            focus(item)
            return
        }
        switch item.action {
        case .open: selectPage(item)
        case .edit, .date, .search: focus(item)
        case .menu: openMenu(item)
        case .nativePicker: break
        case .boardHandle: beginBoardMove(item, selectsDestination: true)
        case .boardLane: finishBoardMove(to: item)
        case .boardCancel: finishBoardMove(to: nil)
        case .copy:
            copyValue(item.value, owner: origin ?? item)
            if item.copyContent == .message && scene.modal { dismissAll() }
        default:
            let wasModal = scene.modal
            let panel = scene.state.panel
            let hadEditor = scene.controls.contains { $0.action == .edit }
            let before = scene.focus
            scene.send(item)
            if scene.modal && (!wasModal || panel != scene.state.panel) {
                if !wasModal { returnFocus.removeAll() }
                returnFocus.append(((origin ?? item).id, panel))
                focus(scene.controls.first)
            } else if wasModal && !scene.modal {
                if item.action == .reply {
                    returnFocus.removeAll()
                    focus(scene.controls.first { $0.action == .edit })
                } else {
                    restoreFocus()
                }
            } else if item.action == .choose, item.semanticRole == .button, let trigger = scene.controls.first(where: { $0.action == .panel }) {
                focus(trigger)
            } else if item.isSticker && scene.keyboardNavigation {
                focus(scene.controls.first { $0.id == item.id } ?? scene.controls.first { $0.isSticker }
                    ?? scene.controls.first { $0.semanticRole == .message || $0.semanticRole == .gridCell })
            } else if isChoice(item) {
                focus(scene.controls.first { $0.id == item.id })
            } else if item.action == .closeTab || item.action == .openTab {
                // Closing another tab leaves focus on the tab that still has it. Otherwise the selected tab takes it.
                focus(
                    scene.controls.first { item.action == .closeTab && $0.id == before && $0.action == .select && $0.semanticRole == .tab }
                        ?? scene.controls.first { $0.action == .select && $0.selected != 0 }
                        ?? scene.controls.first { $0.action == .openTab })
            } else if !hadEditor || [.reply, .clear, .submit].contains(item.action) || restoresChatSearch(item),
                let editor = scene.controls.first(where: { $0.action == .edit })
            {
                focus(editor)
            }
        }
    }

    private func restoreFocus() {
        let target = scene.controls.first { $0.id == returnFocus.first?.id }
            ?? scene.controls.first { $0.action == .choose && $0.semanticRole == .button && $0.value == scene.state.variant }
        returnFocus.removeAll()
        focus(target)
    }

    func dismissAll() {
        if dismissCalendar() { return }
        scene.send(.panel)
        restoreFocus()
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
        if liveConversation?.pendingReply != nil { scene.send(.reply, 0); focusComposer(); return }
        if activeMenu != nil {
            closeMenu()
            return
        }
        if dismissCalendar() { return }
        let hadTooltip = hideTooltip()
        if scene.boardDragging {
            finishBoardMove(to: nil)
            return
        }
        if scene.state.sorting.lifted >= 0 {
            finishMove(cancel: true)
            return
        }
        if dismissReference() { return }
        if scene.state.preview != 0 && scene.controls.contains(where: { $0.action == .peek && $0.semanticRole == .gridCell }) {
            scene.send(.preview, 0)
            return
        }
        if let search = scene.controls.first(where: { $0.action == .edit && $0.semanticRole == .search }),
            !scene.draft.isEmpty, !scene.modal
        {
            scene.edit("")
            focus(search)
        } else if scene.modal && returnFocus.count > 1 {
            let parent = returnFocus.removeLast()
            scene.send(.panel, parent.panel)
            focus(scene.controls.first { $0.id == parent.id })
        } else if scene.state.panel != 0 {
            dismissAll()
        } else if !hadTooltip {
            focus(nil)
        }
    }

    override func keyDown(with event: NSEvent) {
        scene.keyboardNavigation = true
        if handleMenuKey(event) || handleBoardKey(event) || handleLayoutKey(event) { return }
        if let keyPress {
            if keyPress.key == event.keyCode { return }
            cancelPress()
            if event.keyCode == 53 { return }
        }
        if handleDriveKey(event) || handleCollectionKey(event) { return }
        if handleCalendarKey(event) || handleColorKey(event) || handleTagKey(event) || handleSettingsSliderKey(event)
            || handleChoiceKey(event)
        {
            return
        }
        let focused = scene.focused
        if let focused, focused.action == .menu, [125, 126].contains(event.keyCode),
            event.modifierFlags.intersection([.command, .control, .option]).isEmpty
        {
            openMenu(focused, goingUp: event.keyCode == 126)
            return
        }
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
            showContextMenu(for: focused)
            return
        }
        if handleTabEdgeKey(event) { return }
        switch event.keyCode {
        case 48: moveFocus(backwards: event.modifierFlags.contains(.shift))
        case 53: cancelOperation(nil)
        case 36, 49:
            guard !event.isARepeat else { return }
            if let focused {
                if !focused.adjustable { beginPress(focused, key: event.keyCode) }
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
            } else if let focused, scene.modal, scene.controls.contains(where: { $0.semanticRole == .row }),
                let i = scene.controls.firstIndex(where: { $0.id == focused.id })
            {
                let count = scene.controls.count
                focus(scene.controls[(i + step + count) % count])
            } else if let focused, focused.adjustable {
                scene.adjust(
                    focused,
                    by: Int32(
                        focused.semanticRole == .slider && [125, 126].contains(event.keyCode) ? -step : step),
                    vertical: [125, 126].contains(event.keyCode))
            } else if let focused, focused.action == .open {
                if let next = scene.adjacentPage(focused, step: step) { selectPage(next) }
            } else {
                moveWithinGroup(from: focused, step: step)
            }
        default: super.keyDown(with: event)
        }
    }
}
