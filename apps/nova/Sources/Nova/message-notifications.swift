import AppKit
import NovaClient

/// Background message notifications for every window. Off until the person turns them on; turning
/// them on is the only path that asks macOS for permission.
@MainActor final class MessageNotifications {
    static let preferenceKey = "haus.notifications.needsYou"
    let notifier = MessageNotifier()
    let delivery: NotificationDelivery
    private let preferences: UserDefaults
    private(set) var requesting = false

    var enabled: Bool { preferences.bool(forKey: Self.preferenceKey) }

    init(delivery: NotificationDelivery, preferences: UserDefaults) {
        self.delivery = delivery
        self.preferences = preferences
        notifier.isEnabled = { [weak self] in self?.enabled == true }
        notifier.isBackground = { !NSApp.isActive || NSApp.keyWindow == nil }
        notifier.deliver = { [weak self] alert in self?.delivery.deliver(alert) }
        delivery.opened = { [weak self] alert in self?.open(alert) }
    }

    func toggle(from surface: Surface) {
        if enabled {
            preferences.set(false, forKey: Self.preferenceKey)
            announce("Notifications off", from: surface)
            return
        }
        guard !requesting else { return }
        requesting = true
        Task { [weak self, weak surface] in
            guard let self else { return }
            let granted = await delivery.authorize()
            requesting = false
            if granted { preferences.set(true, forKey: Self.preferenceKey) }
            guard let surface else { return }
            announce(granted ? "Notifications on" : Self.blocked, from: surface)
        }
    }

    /// A clicked notification opens its chat in the active tab of the window that is in front,
    /// or the first window signed in to that Server. It closes anything open over the page first,
    /// so it never routes or focuses underneath a dialog. A Task that has left the active list
    /// opens its details instead, which say whether it can still be opened.
    func open(_ alert: MessageAlert) {
        let candidates = lifetime.surfaces.filter { $0.client.server?.id == alert.serverID }
        guard let surface = candidates.first(where: { $0.window === NSApp.mainWindow }) ?? candidates.first else {
            print("Notification target has no window for its Server")
            return
        }
        guard surface.closeOverlays() else {
            return announce("Finish the open dialog, then click the notification again.", from: surface)
        }
        if surface.client.availablePages.contains(alert.destination) {
            surface.navigate(.go(alert.destination))
        } else if case .task(let id) = alert.destination {
            surface.openTaskDetails(id: id)
        } else {
            return announce("That chat is no longer available.", from: surface)
        }
        guard !background, let window = surface.window else { return }
        NSApp.activate()
        window.makeKeyAndOrderFront(nil)
    }

    private func announce(_ text: String, from surface: Surface) {
        NSAccessibility.post(element: surface, notification: .announcementRequested, userInfo: [
            .announcement: text, .priority: NSAccessibilityPriorityLevel.high.rawValue,
        ])
    }

    static let blocked = "Notifications are blocked for Haus. Allow them in System Settings."
}

extension Surface {
    var notificationsEnabled: Bool { lifetime.notifications.enabled }

    @objc func toggleNotifications() { lifetime.notifications.toggle(from: self) }

    /// Closes menus, search, the image viewer and dialogs. False when a dialog refuses to close,
    /// such as one that is still saving.
    fileprivate func closeOverlays() -> Bool {
        actions.close()
        if !commands.isHidden { commands.close() }
        if !chatSearch.isHidden { chatSearch.close(restoringFocus: false) }
        if !viewer.isHidden { viewer.close() }
        while let dialog = activeDialog {
            dialog.dismiss()
            if activeDialog === dialog { return false }
        }
        return true
    }
}
