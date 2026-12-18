import AppKit
import NovaClient
import WebKit

extension Surface: NSMenuItemValidation {
    private typealias MenuRoute = (Scene) -> Navigation?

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
        add(tab, "Close Tab", "w") { $0.webFocused || $0.tabCount > 1 ? .close($0.activeTab) : nil }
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
        tab.addItem(.separator())
        for i in 1...8 {
            add(tab, "Select Tab \(i)", String(i)) { $0.tabCount >= i ? .select(i - 1) : nil }
        }
        add(tab, "Select Last Tab", "9") { $0.tabCount > 1 ? .select($0.tabCount - 1) : nil }
    }

    func validateMenuItem(_ item: NSMenuItem) -> Bool {
        if actions.modal || !viewer.isHidden { return false }
        if !commands.isHidden { return item.action == #selector(showCommands) }
        guard let destination = item.representedObject as? MenuRoute else { return true }
        return destination(scene) != nil
    }

    @objc private func performNavigation(_ item: NSMenuItem) {
        guard let destination = item.representedObject as? MenuRoute,
            let action = destination(scene)
        else { return }
        switch action {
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
        case .commands: showCommands()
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
        case .newTask: openTaskPrompt()
        case .pick:
            if control.homePicker == .model {
                showModelPicker(from: sender)
            } else {
                pickerMenu(sender)?.popUp(positioning: nil, at: .zero, in: sender)
            }
        case .start: client.startTask()
        case .prompt, .transcript, .editor, .files, .webContent, .divider: preconditionFailure("Native input")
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
        scene.webFocused = false
        let previous = client.destination
        client.navigate(action)
        if case .close = action, previous == client.destination { return }
        focusComposer()
    }

    @objc func toggleSidebar() {
        client.sidebar.drop(save: false)
        scene.sidebarHidden.toggle()
        refresh()
    }

    func focusComposer() {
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
        if scene.webFocused { scene.browser.reload() } else { reloadChat() }
    }

    private func reloadChat() {
        if client.connection == .stopped { Task { await client.start() } } else { client.refresh() }
    }
}

final class TargetButton: NSButton {
    var modifiers: NSEvent.ModifierFlags = []
    var middle = false
    private(set) var trackingID: NSUserInterfaceItemIdentifier?
    var isRecovery: Bool { controlAction == .restore || controlAction == .discard }

    private var surface: Surface? { superview as? Surface }
    private var hoverArea: NSTrackingArea?

    private var controlAction: Action? {
        guard let controls = surface?.scene.controls, controls.indices.contains(tag) else { return nil }
        return controls[tag].action
    }

    override func accessibilityRole() -> NSAccessibility.Role? {
        controlAction == .newMenu ? .popUpButton : super.accessibilityRole()
    }

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let hoverArea { removeTrackingArea(hoverArea) }
        let area = NSTrackingArea(
            rect: .zero, options: [.activeInKeyWindow, .mouseEnteredAndExited, .inVisibleRect], owner: self)
        addTrackingArea(area)
        hoverArea = area
    }

    override func mouseEntered(with event: NSEvent) {
        guard isEnabled else { return }
        surface?.scene.hover = identifier?.rawValue
        surface?.draw()
    }

    override func mouseExited(with event: NSEvent) {
        if surface?.scene.hover == identifier?.rawValue {
            surface?.scene.hover = nil
            surface?.draw()
        }
    }

    override var acceptsFirstResponder: Bool { isEnabled }

    override func becomeFirstResponder() -> Bool {
        guard super.becomeFirstResponder() else { return false }
        surface?.scene.keyboardNavigation = NSApp.currentEvent?.type != .leftMouseDown
        surface?.scene.focus = identifier?.rawValue
        surface?.draw()
        return true
    }

    override func resignFirstResponder() -> Bool {
        guard super.resignFirstResponder() else { return false }
        surface?.scene.focus = nil
        surface?.draw()
        return true
    }

    override func keyDown(with event: NSEvent) {
        surface?.scene.keyboardNavigation = true
        if controlAction == .pick, event.keyCode == 48, event.modifierFlags.contains(.shift),
            event.modifierFlags.intersection([.command, .option, .control]).isEmpty,
            surface?.moveHomeFocus(from: self, backwards: true) == true { return }
        if isEnabled, controlAction == .commands || controlAction == .newMenu,
            event.keyCode == 36 || event.keyCode == 49,
            event.modifierFlags.intersection([.command, .option, .control]).isEmpty
        {
            performClick(nil)
            return
        }
        if surface?.sidebarKey(self, event) != true { super.keyDown(with: event) }
    }

    override func menu(for event: NSEvent) -> NSMenu? {
        surface?.sidebarMenu(self) ?? super.menu(for: event)
    }

    override func mouseDown(with event: NSEvent) {
        guard isEnabled, let owner = surface else { return }
        let id = identifier
        trackingID = id
        modifiers = event.modifierFlags
        owner.scene.keyboardNavigation = false
        owner.scene.pressed = id?.rawValue
        owner.scene.hover = id?.rawValue
        owner.draw()
        defer {
            trackingID = nil
            modifiers = []
            owner.scene.pressed = nil
            owner.draw()
        }
        super.mouseDown(with: event)
    }

    override func highlight(_ flag: Bool) {
        super.highlight(flag)
        guard let owner = surface else { return }
        owner.scene.pressed = flag ? identifier?.rawValue : nil
        owner.draw()
    }

    override func otherMouseDown(with event: NSEvent) {
        guard event.buttonNumber == 2 else { return super.otherMouseDown(with: event) }
        middle = true
        defer { middle = false }
        performClick(nil)
    }
}
