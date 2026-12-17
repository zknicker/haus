import AppKit
import NovaClient
import WebKit

extension Surface: NSMenuItemValidation {
    private typealias Destination = (Scene) -> Navigation?

    func installNavigation(go: NSMenu, tab: NSMenu) {
        func add(
            _ menu: NSMenu, _ title: String, _ key: String, _ modifiers: NSEvent.ModifierFlags = .command,
            _ destination: @escaping Destination
        ) {
            let item = menu.addItem(
                withTitle: title, action: #selector(performNavigation), keyEquivalent: key)
            item.keyEquivalentModifierMask = modifiers
            item.target = self
            item.representedObject = destination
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
        guard let destination = item.representedObject as? Destination else { return true }
        return destination(scene) != nil
    }

    @objc private func performNavigation(_ item: NSMenuItem) {
        guard let destination = item.representedObject as? Destination,
            let action = destination(scene)
        else { return }
        switch action {
        case .select(let index) where scene.webFocused: selectPage(index)
        case .close(let index) where scene.webFocused: closePage(index)
        default: navigate(action)
        }
    }

    @objc func activateControl(_ sender: TargetButton) {
        let control = scene.controls[sender.tag]
        let row = sidebarRow(sender)
        client.sidebar.drop(save: false)
        let index = Int(control.value)
        if sender.middle {
            switch control.action {
            case .selectTab, .closeTab: navigate(.close(index))
            case .selectPage, .closePage: closePage(index)
            case .sidebar:
                if let id = row?.destination { client.navigate(.open(id, background: true)) }
            default: break
            }
            return
        }
        switch control.action {
        case .sidebar:
            guard let row else { return }
            switch row {
            case .chat, .task: break
            case .captains: return client.sidebar.toggle("captains")
            case .tasks: return client.sidebar.toggle("tasks")
            case .folder(let folder): return client.sidebar.toggle(folder.id)
            }
            guard let id = row.destination else { return }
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
        case .send: client.send()
        case .newTask: navigate(.go(.home))
        case .pick:
            pickerMenu(sender)?.popUp(positioning: nil, at: .zero, in: sender)
        case .start: client.startTask()
        case .prompt, .transcript, .editor, .webContent, .divider: preconditionFailure("Native input")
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

    func focusComposer() {
        if client.destination == .home {
            window?.makeFirstResponder(prompt)
            return
        }
        window?.makeFirstResponder(editor)
        if let field = editor.currentEditor() {
            field.selectedRange = NSRange(location: field.string.utf16.count, length: 0)
        }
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

    private var surface: Surface? { superview as? Surface }

    override var acceptsFirstResponder: Bool { true }

    override func becomeFirstResponder() -> Bool {
        guard super.becomeFirstResponder() else { return false }
        surface?.scene.focus = title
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
        if surface?.sidebarKey(self, event) != true { super.keyDown(with: event) }
    }

    override func menu(for event: NSEvent) -> NSMenu? {
        surface?.sidebarMenu(self) ?? super.menu(for: event)
    }

    override func mouseDown(with event: NSEvent) {
        modifiers = event.modifierFlags
        defer { modifiers = [] }
        super.mouseDown(with: event)
    }

    override func otherMouseDown(with event: NSEvent) {
        guard event.buttonNumber == 2 else { return super.otherMouseDown(with: event) }
        middle = true
        defer { middle = false }
        performClick(nil)
    }
}
