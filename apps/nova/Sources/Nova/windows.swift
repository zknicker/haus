import AppKit
import HausKit
import NovaClient

@MainActor final class Lifetime: NSObject, NSApplicationDelegate, NSWindowDelegate {
    private var windows: [NSWindow] = []
    private var connections: [ObjectIdentifier: Task<Void, Never>] = [:]
    let notifications = MessageNotifications(
        delivery: parity ? RecordingDelivery() as any NotificationDelivery : SystemDelivery(),
        preferences: parity ? Parity.preferences : .standard)
    var surfaces: [Surface] { windows.compactMap { $0.contentView as? Surface } }

    @discardableResult func openWindow(ready: @escaping (Surface) throws -> Void) throws -> Surface {
        let client = Conversation(port: port, preferences: parity ? Parity.preferences : .standard)
        client.notifier = notifications.notifier
        let surface = try Surface(Scene(client), Renderer())
        let window = NSWindow(
            contentRect: surface.bounds, styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered, defer: false)
        window.isReleasedWhenClosed = false
        window.delegate = self
        window.title = "Haus Nova"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.titlebarSeparatorStyle = .none
        window.tabbingMode = .disallowed
        window.contentMinSize = CGSize(width: 720, height: 500)
        window.contentView = surface
        if let previous = NSApp.keyWindow {
            window.cascadeTopLeft(from: NSPoint(x: previous.frame.minX + 22, y: previous.frame.maxY - 22))
        } else {
            window.center()
        }
        surface.followAppearance()
        windows.append(window)
        if windows.count == 1 {
            if !parity { window.setFrameAutosaveName("HausNova") }
            installMenu(surface)
        }
        client.workspaceReady = { [weak surface] in
            guard let surface, surface.window != nil else { return }
            do { try ready(surface) } catch { NSLog("Workspace restore failed: %@", error.localizedDescription) }
        }
        if !background { window.makeKeyAndOrderFront(nil) }
        connect(surface)
        return surface
    }

    func connect(_ surface: Surface) {
        guard let window = surface.window else { return }
        let key = ObjectIdentifier(window)
        connections[key]?.cancel()
        connections[key] = Task { [client = surface.client] in await client.start() }
    }

    func applicationDidBecomeActive(_ notification: Notification) {
        for surface in surfaces {
            surface.viewportChanged()
            surface.client.sidebar.refresh()
        }
    }

    func applicationDidResignActive(_ notification: Notification) {
        for surface in surfaces { surface.viewportChanged() }
    }

    func applicationWillTerminate(_ notification: Notification) {
        do { try saveWorkspace() } catch { NSLog("Workspace save failed: %@", error.localizedDescription) }
    }

    private func owner(_ notification: Notification) -> Surface? {
        (notification.object as? NSWindow)?.contentView as? Surface
    }

    func windowDidUpdate(_ notification: Notification) {
        guard let surface = owner(notification) else { return }
        surface.trackPaneFocus()
        if let lifted = surface.client.sidebar.lifted, lifted != surface.focusedSidebarChat {
            surface.client.sidebar.drop(save: false)
        }
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        guard !parity, windows.count > 1, let view = sender.contentView as? Surface,
            !view.client.unsentText.isEmpty || !view.client.home.prompt.isEmpty else { return true }
        let alert = NSAlert()
        alert.messageText = "Discard drafts in this window?"
        alert.informativeText = "Closing this window will discard its unsent drafts."
        alert.addButton(withTitle: "Cancel")
        alert.addButton(withTitle: "Discard Drafts").hasDestructiveAction = true
        return alert.runModal() == .alertSecondButtonReturn
    }

    func windowWillClose(_ notification: Notification) {
        guard let window = notification.object as? NSWindow else { return }
        if windows.count == 1 {
            NSApp.terminate(nil)
            return
        }
        connections.removeValue(forKey: ObjectIdentifier(window))?.cancel()
        windows.removeAll { $0 === window }
        if let next = surfaces.first(where: { $0.window?.isKeyWindow == true }) ?? surfaces.first {
            routeMenus(to: next)
        }
        window.delegate = nil
        window.contentView = nil
    }

    func windowDidBecomeKey(_ notification: Notification) {
        guard let surface = owner(notification) else { return }
        routeMenus(to: surface)
        surface.viewportChanged()
    }

    private func routeMenus(to surface: Surface) {
        for group in NSApp.mainMenu?.items ?? [] {
            for item in group.submenu?.items ?? [] where item.target is Surface { item.target = surface }
        }
    }

    func windowDidResignKey(_ notification: Notification) {
        guard let surface = owner(notification) else { return }
        surface.actions.close()
        surface.mentions.close()
        surface.closeModelPicker(animated: false)
        surface.viewportChanged()
    }

    func windowDidChangeOcclusionState(_ notification: Notification) {
        owner(notification)?.displayChanged()
        owner(notification)?.viewportChanged()
    }

    private func installMenu(_ surface: Surface) {
        let menu = NSMenu()
        func group(_ name: String) -> NSMenu {
            let items = NSMenu(title: name)
            menu.addItem(withTitle: name, action: nil, keyEquivalent: "").submenu = items
            return items
        }
        let app = group("Haus Nova")
        app.addItem(withTitle: "Appearance…", action: #selector(Surface.showAppearance), keyEquivalent: ",").target = surface
        app.addItem(withTitle: "Notifications", action: #selector(Surface.toggleNotifications), keyEquivalent: "").target = surface
        app.addItem(.separator())
        app.addItem(
            withTitle: "Quit Haus Nova", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let file = group("File")
        file.addItem(withTitle: "New Window", action: #selector(newWindow), keyEquivalent: "n").target = self
        file.addItem(withTitle: "Close Window", action: #selector(NSWindow.performClose(_:)),
                     keyEquivalent: "W")
        let edit = group("Edit")
        for (title, key, action) in [
            ("Undo", "z", "undo:"), ("Redo", "Z", "redo:"), ("Cut", "x", "cut:"),
            ("Copy", "c", "copy:"), ("Paste", "v", "paste:"), ("Select All", "a", "selectAll:"),
        ] {
            edit.addItem(withTitle: title, action: Selector(action), keyEquivalent: key)
        }
        let view = group("View")
        view.addItem(withTitle: "Reload", action: #selector(Surface.reload), keyEquivalent: "r").target = surface
        surface.installPaneCommands(view)
        let go = group("Go"), tab = group("Tab")
        surface.installNavigation(go: go, tab: tab)
        tab.addItem(withTitle: "Move Tab to New Window", action: #selector(Surface.detachTab),
                    keyEquivalent: "").target = surface
        NSApp.mainMenu = menu
    }

    @objc private func newWindow() {
        do { try openWindow { $0.focusComposer() } }
        catch { NSApp.presentError(error) }
    }
}

extension Surface {
    @discardableResult func moveTab(id: UUID, to target: Surface, at index: Int, newWindow: Bool = false) -> Bool {
        guard client.moveTab(id: id, to: target.client, at: index, newWindow: newWindow) else { return false }
        target.scene.webFocused = false
        target.focusComposer()
        if !background { target.window?.makeKeyAndOrderFront(nil) }
        return true
    }

    @objc func detachTab() {
        guard !scene.webFocused, let id = scene.tabs.current?.id else { return }
        detach(id)
    }

    func detach(_ id: UUID) {
        guard scene.tabs.pages.count > 1, client.canDetach(id) else { return }
        do {
            try lifetime.openWindow { [weak self] target in
                guard let self, window != nil, moveTab(id: id, to: target, at: 0, newWindow: true) else {
                    target.window?.close()
                    return
                }
            }
        } catch { NSApp.presentError(error) }
    }
}
