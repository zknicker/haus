import AppKit
import HausKit
import NovaClient

extension Scene {
    var canCloseMainTab: Bool { tabs.pages.count > 1 || (tabs.current != nil && client.destination != .home) }
    var canCloseTab: Bool { webFocused || canCloseMainTab }

    func hasHistory(back: Bool) -> Bool {
        if webFocused { return back ? browser.current?.canGoBack == true : browser.current?.canGoForward == true }
        if let page = tabs.current, page.destination == .newTab,
            back ? newTabPage.canBack(page.id) : newTabPage.canForward(page.id) { return true }
        return back ? tabs.canBack : tabs.canForward
    }
}

extension Surface {
    func openNewTab(inBrowser: Bool) {
        if inBrowser {
            scene.browser.openStart()
            focusPage()
        } else {
            navigate(.newTab)
        }
    }

    @objc func editLocation() {
        if scene.webFocused { address.focus() }
        else { scene.newTabPage.focusAddress() }
    }

    func accountMenu() -> NSMenu {
        let menu = NSMenu()
        if let name = client.server?.displayName {
            menu.addItem(withTitle: name, action: nil, keyEquivalent: "")
            menu.addItem(.separator())
        }
        menu.addItem(withTitle: "Appearance…", action: #selector(showAppearance), keyEquivalent: ",").target = self
        menu.addItem(withTitle: "Notifications", action: #selector(toggleNotifications), keyEquivalent: "").target = self
        if client.connection != .live {
            menu.addItem(.separator())
            menu.addItem(withTitle: "Reconnect", action: #selector(reconnect), keyEquivalent: "").target = self
        }
        return menu
    }

    @objc private func reconnect() { lifetime.connect(self) }

    func showAccount(from sender: TargetButton) {
        accountMenu().popUp(positioning: nil, at: NSPoint(x: sender.bounds.maxX, y: 0), in: sender)
    }
}

extension Scene {
    private var preferences: UserDefaults { parity ? Parity.preferences : .standard }

    var sidebarWidth: CGFloat {
        get { CGFloat(preferences.object(forKey: "haus.appSidebar.width") as? Double ?? 240) }
        set { preferences.set(Double(newValue.rounded()), forKey: "haus.appSidebar.width") }
    }
}

extension Surface {
    func installSidebarDivider() {
        addSubview(sidebarDivider)
        sidebarDivider.isUncovered = divider.isUncovered
        sidebarDivider.onResize = { [weak self] position, keyboard in
            guard let self else { return }
            if keyboard { scene.keyboardNavigation = true }
            scene.sidebarWidth += position - (sidebarDivider.frame.midX - 0.5)
            for surface in lifetime.surfaces { surface.refresh() }
        }
        sidebarDivider.onTab = { [weak self] backwards in
            if backwards { self?.focusSidebar() } else { self?.focusComposer() }
        }
    }

    func alignSidebarDivider() {
        guard let split = KitPaneSplitter.layout(in: scene.items, matching: { $0.action == .sidebarWidth }) else {
            sidebarDivider.conceal()
            return
        }
        sidebarDivider.identifier = NSUserInterfaceItemIdentifier(scene.identifier(split.target))
        sidebarDivider.update(target: split.target, range: split.range)
    }
}
