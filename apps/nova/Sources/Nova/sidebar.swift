import HausModels
import AppKit
import NovaClient

extension Surface {
    var focusedSidebarChat: String? {
        (window?.firstResponder as? TargetButton).flatMap { sidebarRow($0)?.chat?.id }
    }

    @objc func focusSidebar() {
        if scene.sidebarHidden { toggleSidebar() }
        if let first = buttons.first(where: { scene.controls[$0.tag].action == .sidebar }) {
            window?.makeFirstResponder(first)
        }
    }

    func sidebarRow(_ button: TargetButton) -> Sidebar.Row? {
        guard scene.controls.indices.contains(button.tag) else { return nil }
        let item = scene.controls[button.tag]
        return item.action == .sidebar ? scene.rows[Int(item.value)] : nil
    }

    func sidebarKey(_ button: TargetButton, _ event: NSEvent) -> Bool {
        guard let row = sidebarRow(button), let window else { return false }
        let flags = event.modifierFlags.intersection([.command, .option, .control, .shift])
        // Return opens like a click; Shift opens a foreground tab and Command a background tab.
        if event.keyCode == 36, row.destination != nil, flags == .shift || flags == .command {
            openSidebarRow(row, background: flags == .command)
            return true
        }
        guard flags.subtracting(.shift).isEmpty else { return false }
        let sidebar = client.sidebar
        var announcement: String?
        switch event.keyCode {
        case 49 where row.chat?.isAll == false:
            if let chat = row.chat, sidebar.lifted == nil {
                sidebar.lift(chat)
                announcement =
                    "Picked up \(row.title). Move with the arrow keys. Space drops. Escape cancels."
            } else {
                sidebar.drop(save: true)
                announcement = "Placed \(row.title)"
            }
        case 53 where sidebar.lifted != nil:
            sidebar.drop(save: false)
            announcement = "Reordering canceled"
        case 125, 126:
            let step = event.keyCode == 125 ? 1 : -1
            if let id = sidebar.lifted {
                sidebar.move(step)
                if let next = window.firstResponder as? TargetButton, focusedSidebarChat == id {
                    announcement = "Moved \(next.title) to row \(Int(scene.controls[next.tag].value) + 1)"
                }
            } else {
                let destination = scene.controls[button.tag].value + Int32(step)
                guard scene.rows.indices.contains(Int(destination)) else { return true }
                func target() -> TargetButton? {
                    buttons.first { sidebarRow($0) != nil && scene.controls[$0.tag].value == destination }
                }
                if target() == nil { refresh(scroll: Int32(step)) }
                if let next = target() { window.makeFirstResponder(next) }
            }
        case 36: button.performClick(nil)
        default: return false
        }
        if let announcement {
            NSAccessibility.post(
                element: window, notification: .announcementRequested,
                userInfo: [
                    .announcement: announcement, .priority: NSAccessibilityPriorityLevel.medium.rawValue,
                ])
        }
        return true
    }

    func sidebarMenu(_ button: TargetButton) -> NSMenu? {
        guard scene.controls.indices.contains(button.tag) else { return nil }
        let target = scene.controls[button.tag]
        guard target.action == .sidebar || target.action == .rowMenu else { return nil }
        let row = scene.rows[Int(target.value)]
        client.sidebar.drop(save: false)
        let menu = NSMenu()
        @discardableResult
        func add(_ title: String, to parent: NSMenu, _ action: @escaping (Surface) -> Void) -> NSMenuItem {
            let item = parent.addItem(withTitle: title, action: #selector(folderAction), keyEquivalent: "")
            item.target = self
            item.representedObject = action
            return item
        }
        if row.destination != nil {
            add("Open", to: menu) { surface in
                if let id = row.destination, surface.client.availablePages.contains(id) { surface.navigate(.go(id)) }
            }
            add("Open in new tab", to: menu) { $0.openSidebarRow(row, background: true) }
        }
        if let agent = row.chat?.captainID {
            add("Profile", to: menu) { $0.showCaptainProfile(agentID: agent) }
        }
        if let chat = row.chat, chat.kind == .channel {
            menu.addItem(.separator())
            if !chat.isAll, client.canManageProjects {
                add("Archive project", to: menu) { $0.archiveProject(chat) }
            }
            add("Archived projects…", to: menu) { $0.showArchivedProjects() }
        }
        guard client.sidebar.canFile, let folders = client.sidebar.folders else {
            return menu.items.isEmpty ? nil : menu
        }
        if !menu.items.isEmpty, row.chat?.captainID != nil { menu.addItem(.separator()) }
        switch row {
        case .task, .tasks: break
        case .captains:
            add("New folder…", to: menu) { $0.nameFolder() }
        case .folder(let folder):
            add("Rename folder…", to: menu) { $0.nameFolder(id: folder.id, name: folder.name) }
            add("Delete folder", to: menu) { $0.file(.delete(folder.id)) }
        case .chat(let chat):
            guard let id = chat.captainID else { return menu.items.isEmpty ? nil : menu }
            let choices = NSMenu()
            menu.addItem(withTitle: "Move to folder", action: nil, keyEquivalent: "").submenu = choices
            let current = folders.folder(of: id)
            for folder in folders.folders {
                let item = add(folder.name, to: choices) { $0.file(.move(id, folder: folder.id)) }
                if current?.id == folder.id { item.state = .on }
            }
            if !folders.folders.isEmpty { choices.addItem(.separator()) }
            _ = add("New folder…", to: choices) { $0.nameFolder(agent: id) }
            if current != nil {
                _ = add("Remove from folder", to: choices) { $0.file(.move(id, folder: nil)) }
            }
        }
        return menu
    }

    /// A background tab leaves the current page and the row's focus alone, like Electron's menu item.
    func openSidebarRow(_ row: Sidebar.Row, background: Bool) {
        guard let id = row.destination, client.availablePages.contains(id) else { return }
        if background { client.navigate(.open(id, background: true)) } else { navigate(.open(id, background: false)) }
    }

    @objc private func folderAction(_ sender: NSMenuItem) {
        (sender.representedObject as? (Surface) -> Void)?(self)
    }

    private func nameFolder(id: String? = nil, name: String = "", agent: String? = nil) {
        guard let window else { return }
        let alert = NSAlert()
        alert.messageText = id == nil ? "New folder" : "Rename folder"
        let field = NSTextField(string: name)
        field.frame.size = CGSize(width: 260, height: 24)
        field.placeholderString = "Folder name"
        field.setAccessibilityLabel("Folder name")
        alert.accessoryView = field
        alert.window.initialFirstResponder = field
        alert.addButton(withTitle: id == nil ? "Create" : "Rename")
        alert.addButton(withTitle: "Cancel")
        alert.beginSheetModal(for: window) { [weak self] response in
            guard response == .alertFirstButtonReturn else { return }
            let name = field.stringValue.trimmingCharacters(in: .whitespacesAndNewlines)
            if let id { self?.file(.rename(id, name: name)) } else { self?.file(.create(name, agent: agent)) }
        }
    }

    private func file(_ action: Sidebar.Filing) {
        Task {
            do { try await client.sidebar.file(action) } catch {
                guard let window else { return }
                _ = await NSAlert(error: error).beginSheetModal(for: window)
            }
        }
    }
}
