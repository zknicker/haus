import AppKit
import NovaClient
import WebKit

extension Surface: NSMenuItemValidation {
    typealias MenuRoute = (Scene) -> Navigation?

    func installNavigation(go: NSMenu, tab: NSMenu) {
        func add(
            _ menu: NSMenu, _ title: String, _ key: String, _ modifiers: NSEvent.ModifierFlags = .command,
            _ destination: @escaping MenuRoute
        ) {
            let item = menu.addItem(
                withTitle: title, action: #selector(performNavigation), keyEquivalent: key)
            item.keyEquivalentModifierMask = modifiers
            item.target = self
            item.representedObject = destination
        }
        go.addItem(withTitle: "Command menu", action: #selector(showCommands), keyEquivalent: "k").target = self
        go.addItem(withTitle: "Search Messages", action: #selector(showChatSearch), keyEquivalent: "f").target = self
        let toggle = go.addItem(withTitle: "Toggle Sidebar", action: #selector(toggleSidebar), keyEquivalent: "s")
        toggle.keyEquivalentModifierMask = [.command, .control]
        toggle.target = self
        for section in Section.allCases {
            add(go, section.title, String(section.rawValue + 1), [.command, .option]) {
                $0.tabs.current == nil || $0.webFocused ? nil : .go(.section(section))
            }
        }
        go.addItem(withTitle: "Focus Sidebar", action: #selector(focusSidebar), keyEquivalent: "").target =
            self
        add(go, "Back", "[") { $0.canBack ? .back : nil }
        add(go, "Forward", "]") { $0.canForward ? .forward : nil }
        add(go, "New Task", "") { $0.tabs.current == nil ? nil : .go(.home) }
        go.addItem(withTitle: "Open Location", action: #selector(editLocation), keyEquivalent: "l").target = self
        add(tab, "New Tab", "t") { $0.tabs.current == nil ? nil : .newTab }
        add(tab, "Close Tab", "w") { $0.canCloseTab ? .close($0.activeTab) : nil }
        add(tab, "Reopen Closed Tab", "t", [.command, .shift]) {
            !$0.webFocused && $0.tabs.canReopen ? .reopen : nil
        }
        tab.addItem(.separator())
        for (title, key, step) in [
            ("Select Next Tab", NSRightArrowFunctionKey, 1),
            ("Select Previous Tab", NSLeftArrowFunctionKey, -1),
        ] {
            add(tab, title, String(UnicodeScalar(key)!), [.command, .option]) { scene in
                let count = scene.tabCount
                return count > 1 ? .select((scene.activeTab + count + step) % count) : nil
            }
        }
        installTabOrder(tab)
        tab.addItem(.separator())
        for i in 1...8 {
            add(tab, "Select Tab \(i)", String(i)) { $0.tabCount >= i ? .select(i - 1) : nil }
        }
        add(tab, "Select Last Tab", "9") { $0.tabCount > 1 ? .select($0.tabCount - 1) : nil }
    }

    func validateMenuItem(_ item: NSMenuItem) -> Bool {
        if item.action == #selector(toggleNotifications) {
            item.state = notificationsEnabled ? .on : .off
            if lifetime.notifications.requesting { return false }
        }
        if activeDialog != nil || actions.modal || !viewer.isHidden { return false }
        if !commands.isHidden { return item.action == #selector(showCommands) }
        if !chatSearch.isHidden { return item.action == #selector(showChatSearch) }
        if item.action == #selector(showChatSearch) { return canSearchMessages }
        if item.action == #selector(editLocation) {
            return scene.webFocused ? scene.browser.current?.document == nil : client.destination == .newTab
        }
        if item.action == #selector(detachTab) {
            guard !scene.webFocused, scene.tabs.pages.count > 1, let id = scene.tabs.current?.id else { return false }
            return client.canDetach(id)
        }
        if [#selector(swapPanes), #selector(focusLeadingPane), #selector(focusTrailingPane)].contains(item.action) {
            return scene.browser.current != nil
        }
        guard let destination = item.representedObject as? MenuRoute else { return true }
        return destination(scene) != nil
    }

    @objc func performNavigation(_ item: NSMenuItem) {
        guard let destination = item.representedObject as? MenuRoute,
            let action = destination(scene)
        else { return }
        switch action {
        case .newTab: openNewTab(inBrowser: scene.webFocused)
        case .select(let index) where scene.webFocused: selectPage(index)
        case .close(let index) where scene.webFocused: closePage(index)
        default: navigate(action)
        }
    }

    @objc func activateControl(_ sender: TargetButton) {
        guard sender.superview === self, sender.isEnabled, scene.controls.indices.contains(sender.tag),
            sender.trackingID == nil || sender.trackingID == sender.identifier else { return }
        let control = scene.controls[sender.tag]
        let row = sidebarRow(sender)
        client.sidebar.drop(save: false)
        let index = Int(control.value)
        let destination: Destination? =
            control.action == .section
            ? .section(Section(rawValue: control.value)!) : row?.destination
        if sender.middle {
            switch control.action {
            case .selectTab, .closeTab: navigate(.close(index))
            case .selectPage, .closePage: closePage(index)
            case .sidebar, .section:
                if let id = destination { client.navigate(.open(id, background: true)) }
            default: break
            }
            return
        }
        switch control.action {
        case .sectionEntry:
            guard let rows = client.sections.rows, rows.indices.contains(index) else { return }
            let id = rows[index].id
            switch client.sections.current {
            case .inbox: openDecision(id: id)
            case .issues: openIssue(id: id)
            case .activity: openActivity(id: id)
            case .tasks: openTaskDetails(id: id)
            case .drive: openDrive(path: id)
            case nil: break
            }
        case .commands: showCommands()
        case .rowMenu:
            sidebarMenu(sender)?.popUp(positioning: nil, at: NSPoint(x: 0, y: sender.bounds.maxY), in: sender)
        case .newMenu: showNewTaskMenu(from: sender)
        case .toggleSidebar: toggleSidebar()
        case .section, .sidebar:
            switch row {
            case .chat, .task, nil: break
            case .captains: return client.sidebar.toggle("captains")
            case .tasks: return client.sidebar.toggle("tasks")
            case .folder(let folder): return client.sidebar.toggle(folder.id)
            }
            guard let id = destination else { return }
            if sender.modifiers.contains(.shift) {
                navigate(.open(id, background: false))
            } else if sender.modifiers.contains(.command) {
                client.navigate(.open(id, background: true))
            } else {
                navigate(.go(id))
            }
        case .selectPage: selectPage(index)
        case .closePage: closePage(index)
        case .reloadPage: scene.browser.reload()
        case .selectTab: navigate(.select(index))
        case .closeTab: navigate(.close(index))
        case .back: navigate(.back)
        case .forward: navigate(.forward)
        case .reload: reloadChat()
        case .send: submitComposer()
        case .attach: attachFiles()
        case .cancelReply:
            client.cancelReply()
            window?.makeFirstResponder(editor)
        case .restore, .discard:
            guard scene.recoveries.indices.contains(index) else { return }
            let failed = scene.recoveries[index]
            if control.action == .restore {
                if client.restoreFailedSend(failed.id) { window?.makeFirstResponder(editor) }
            } else {
                client.discardFailedSend(failed.id)
                window?.makeFirstResponder(editor)
            }
        case .newTab: openNewTab(inBrowser: index == 1)
        case .account: showAccount(from: sender)
        case .pick:
            if control.homePicker == .model {
                showModelPicker(from: sender)
            } else {
                pickerMenu(sender)?.popUp(positioning: nil, at: .zero, in: sender)
            }
        case .start: client.startTask()
        case .prompt, .transcript, .editor, .files, .webContent, .divider, .filter, .newPage, .sidebarWidth: preconditionFailure("Native input")
        }
    }

    func navigate(_ action: Navigation) {
        if scene.webFocused, let page = scene.browser.current {
            switch action {
            case .back:
                page.goBack()
                return
            case .forward:
                page.goForward()
                return
            default: break
            }
        }
        if !scene.webFocused, let id = scene.newTabPage.shown {
            switch action {
            case .back where scene.newTabPage.step(back: true, tab: id): return scene.newTabPage.focus()
            case .forward where scene.newTabPage.step(back: false, tab: id): return scene.newTabPage.focus()
            default: break
            }
        }
        scene.webFocused = false
        let previous = client.destination
        client.navigate(action)
        switch action {
        case .close where previous == client.destination: return
        case .move(_, let to):
            // Keep focus where it is, such as on the moved tab button.
            announceTabMove(to: to)
            return
        default: focusComposer()
        }
    }

    @objc func toggleSidebar() {
        client.sidebar.drop(save: false)
        scene.sidebarHidden.toggle()
        refresh()
    }

    /// A status change may move the row outside the visible page while its dialog is open.
    func focusEntry(_ id: String) {
        guard let index = client.sections.rows?.firstIndex(where: { $0.id == id }) else { return }
        func row() -> TargetButton? {
            buttons.first {
                let item = scene.controls[$0.tag]
                return item.action == .sectionEntry && Int(item.value) == index
            }
        }
        if row() == nil {
            scene.sectionScroll = Int32(index)
            refresh()
        }
        if let target = row(), target.acceptsFirstResponder { window?.makeFirstResponder(target) }
    }

    func focusComposer() {
        if client.destination == .newTab { return scene.newTabPage.focus() }
        if client.sections.current != nil {
            window?.makeFirstResponder(self)
            return
        }
        if client.destination == .home {
            window?.makeFirstResponder(prompt)
            return
        }
        guard !editorScroll.isHidden else { return }
        if window?.firstResponder !== editor { window?.makeFirstResponder(editor) }
    }

    @objc func reload() {
        if scene.webFocused { scene.browser.reload() } else if !scene.newTabPage.reload() { reloadChat() }
    }

    private func reloadChat() {
        if client.connection == .stopped { lifetime.connect(self) } else { client.refresh() }
    }
}
