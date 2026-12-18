import AppKit

@MainActor private final class MenuChoice: NSObject {
    let owner: String
    let generation: Int
    let command: Command

    init(_ owner: Command, _ generation: Int, _ command: Command) {
        self.owner = owner.id
        self.generation = generation
        self.command = command
    }
}

extension GalleryView {
    override func menu(for event: NSEvent) -> NSMenu? {
        guard let control = self.control(at: convert(event.locationInWindow, from: nil)) else { return nil }
        return contextMenu(for: control)
    }

    func contextMenu(for control: Command) -> NSMenu? {
        guard control.action != .nativePicker else { return nil }
        let menu = NSMenu()
        menu.autoenablesItems = false
        func add(_ title: String, _ command: Command) {
            let item = menu.addItem(withTitle: title, action: #selector(choose(_:)), keyEquivalent: "")
            item.representedObject = MenuChoice(control, scene.generation, command)
            item.target = self
            if command.type == .menuItem {
                item.state = command.menuSelected ? .on : .off
                item.isEnabled = command.menuEnabled
            }
        }
        if let choices = scene.menus[control.id] {
            for item in choices {
                switch item.menuDecoration {
                case .header: menu.addItem(.sectionHeader(title: item.title))
                case .separator: menu.addItem(.separator())
                case nil: add(item.title, item)
                }
            }
        } else if control.action == .open {
            add("Show " + control.title, control)
            var copy = control
            copy.option = Action.copy.rawValue
            copy.value = Copy.target.rawValue
            add("Copy name", copy)
        } else {
            return nil
        }
        return menu
    }

    func openContext(_ control: Command, at point: CGPoint? = nil) -> Bool {
        guard let popup = scene.menus[control.id]?.first(where: { $0.semanticRole == .popup }) else {
            return false
        }
        let bounds = control.bounds
        scene.keyboardNavigation = point == nil
        scene.setMenuAnchor(point ?? CGPoint(x: bounds.midX, y: bounds.maxY), in: control)
        activate(popup, from: control)
        return true
    }

    func showContextMenu(for control: Command, at point: CGPoint? = nil) {
        if control.action == .menu {
            openMenu(control)
            return
        }
        if openContext(control, at: point) { return }
        guard window?.isVisible == true, let menu = contextMenu(for: control) else { return }
        menu.popUp(positioning: nil, at: point ?? CGPoint(x: control.bounds.minX, y: control.bounds.maxY + 3), in: self)
    }

    @objc private func choose(_ item: NSMenuItem) {
        guard item.isEnabled, let choice = item.representedObject as? MenuChoice, choice.generation == scene.generation,
            let owner = scene.controls.first(where: { $0.id == choice.owner })
        else { return }
        if choice.command.semanticRole == .popup {
            _ = openContext(owner)
        } else if choice.command.action == .copy {
            copyValue(choice.command.value, owner: owner)
        } else {
            activate(choice.command, from: owner)
        }
    }

    func copyValue(_ value: Int32, owner: Command) {
        let text: String
        var issueNotice: (value: Int32, message: String)?
        guard let content = Copy(rawValue: value) else { return }
        switch content {
        case .target:
            text =
                owner.action == .menu
                ? scene.controls.first { $0.semanticRole == .movable && $0.value == owner.value }?.title
                    ?? owner.title
                : owner.title
        case .message:
            text =
                scene.items.first {
                    $0.type == .target && $0.semanticRole == .message && $0.copyContent == .message
                }?.title ?? ""
        case .snippet:
            text = scene.controls.first { $0.semanticRole == .message && $0.copyContent == .snippet }?.title ?? ""
        case .sent: text = scene.submitted
        case .link:
            text = scene.story == .story16_tools && owner.action == .select && owner.value == 0
                ? "https://haus.chat/changelog" : "https://haus.chat"
        case .draft: text = scene.draft
        case .markdown: text = owner.title
        case .history: text = scene.history
        case .color: text = scene.hex(scene.state.variant)
        case .name: text = scene.controls.first { $0.semanticRole == .row && $0.action == .none }?.title ?? owner.title
        case .issueCode, .issueLink:
            guard let code = scene.controls.first(where: { $0.semanticRole == .row && $0.action == .none })?.title
            else { return }
            if content == .issueCode {
                text = code
                issueNotice = (1, "\(code) copied")
            } else {
                text = "https://haus.chat/s/dev/issues/\(code)"
                issueNotice = (2, "Link copied")
            }
        }
        guard !text.isEmpty else { return }
        if scene.story == .story40_button {
            copyButton.copyText(text, to: clipboard)
            return
        }
        clipboard.clearContents()
        let copied = clipboard.setString(text, forType: .string)
        if let issueNotice {
            scene.showNotice(copied ? issueNotice.value : 3)
            announce(copied ? issueNotice.message : "Could not copy")
        } else if copied {
            if owner.action != .open { scene.send(.copy) }
            announce("Copied")
        }
    }
}
