import AppKit
import NovaClient

extension Parity {
    private struct NotificationsRequest: Decodable {
        let chatID, mentionBefore, plain, mention, probe, mentionAfter: String
    }

    struct NotificationsReport: Encodable {
        struct Alert: Encodable {
            let messageID, chatID, reason, title, body: String
        }
        let chatID: String
        let defaultOff, optedInByMenu, stayedInBackground: Bool
        let authorizationRequests, windows: Int
        let alerts: [Alert]
        let openedChatID: String
        let closedOverlayOnOpen, missingTaskOpenedDetails, observedReconnecting: Bool
        let unavailable: [String]
    }

    static func notifications(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(NotificationsRequest.self, from: data)
        let client = surface.client
        guard let recorder = lifetime.notifications.delivery as? RecordingDelivery,
            client.selected?.id == request.chatID
        else { throw Failure(reason: "Notifications need the recording boundary and #all") }
        let defaultOff = !surface.notificationsEnabled && recorder.delivered.isEmpty
            && recorder.authorizationRequests == 0
        guard defaultOff else { throw Failure(reason: "Notifications were on before the person opted in") }

        try performMenu(try menuItem { $0.title == "New Window" })
        try await notifyWait("Open a second live window", seconds: 10) {
            lifetime.surfaces.count == 2 && lifetime.surfaces.allSatisfy { $0.client.connection == .live }
                && lifetime.surfaces[1].client.destination == .section(.inbox)
        }
        let other = lifetime.surfaces[1]
        try notifySignal("nova-notify-ready", in: output)

        try await notifyWait("Receive a mention while notifications are off", seconds: 10) {
            posted(request.mentionBefore, in: surface)
        }
        guard recorder.delivered.isEmpty else { throw Failure(reason: "Notified before opting in") }

        let toggle = try menuItem { $0.action == #selector(Surface.toggleNotifications) }
        guard surface.validateMenuItem(toggle), toggle.state == .off else {
            throw Failure(reason: "The notification menu item must start unchecked")
        }
        try performMenu(toggle)
        try await notifyWait("Opt in through the menu", seconds: 5) {
            surface.notificationsEnabled && recorder.authorizationRequests == 1
        }
        guard surface.validateMenuItem(toggle), toggle.state == .on else {
            throw Failure(reason: "The notification menu item must show its checked state")
        }
        try performMenu(try menuItem {
            $0.action == #selector(Surface.performNavigation(_:)) && $0.title == Section.inbox.title
        })
        guard client.destination == .section(.inbox) else { throw Failure(reason: "Could not leave #all") }
        try notifySignal("nova-notify-armed", in: output)

        try await notifyWait("Record one notification for the live mention", seconds: 10) {
            !recorder.delivered.isEmpty
        }
        guard recorder.delivered.count == 1, let alert = recorder.delivered.first,
            alert.chatID == request.chatID, alert.reason == .mention, alert.destination == .chat(request.chatID)
        else { throw Failure(reason: "Expected exactly one mention notification, got \(recorder.delivered)") }
        try notifySignal("nova-notified", in: output)

        surface.showCommands()
        guard !surface.commands.isHidden else { throw Failure(reason: "The command menu did not open") }
        recorder.click(alert)
        try await notifyWait("Open the chat from the notification", seconds: 10) {
            client.selected?.id == request.chatID && !client.isReading && posted(request.mention, in: surface)
        }
        let closedOverlay = surface.commands.isHidden && surface.activeDialog == nil
            && surface.window?.firstResponder === surface.editor
        guard closedOverlay else { throw Failure(reason: "Clickthrough routed underneath the command menu") }
        let missingTask = try await openMissingTask(alert, in: surface)
        guard alert.messageID == client.messages?.first(where: { $0.content == request.mention })?.id,
            surface.transcript.rows.contains(where: { $0.message.id == alert.messageID })
        else { throw Failure(reason: "The notification named a different message than the opened chat shows") }
        let stayedInBackground = !NSApp.isActive && NSApp.keyWindow == nil
            && lifetime.surfaces.allSatisfy { $0.window?.isKeyWindow == false }
        guard stayedInBackground, other.client.destination == .section(.inbox) else {
            throw Failure(reason: "Clickthrough took focus or moved the other window")
        }
        try notifySignal("nova-opened", in: output)

        try await notifyWait("Notice the Server restart", seconds: 12) {
            lifetime.surfaces.contains { $0.client.connection != .live }
        }
        try await notifyWait("Reconnect both windows", seconds: 15) {
            lifetime.surfaces.allSatisfy { $0.client.connection == .live }
        }
        try notifySignal("nova-notify-recovered", in: output)
        try await notifyWait("Record the mention sent after reconnecting", seconds: 20) {
            recorder.delivered.count >= 2 && posted(request.mentionAfter, in: surface)
        }
        try await Task.sleep(for: .milliseconds(1500))
        let ids = recorder.delivered.map(\.messageID)
        let quiet = [request.mentionBefore, request.plain, request.probe].compactMap { content in
            client.messages?.first { $0.content == content }?.id
        }
        guard ids.count == 2, Set(ids).count == 2, ids.first == alert.messageID, quiet.count == 3,
            Set(quiet).isDisjoint(with: ids)
        else { throw Failure(reason: "Reconnect or the second window repeated a notification: \(ids)") }

        try capture(surface, to: output.appendingPathComponent("nova.png"))
        other.window?.close()
        return NotificationsReport(
            chatID: request.chatID, defaultOff: defaultOff, optedInByMenu: true,
            stayedInBackground: stayedInBackground,
            authorizationRequests: recorder.authorizationRequests, windows: 2,
            alerts: recorder.delivered.map {
                .init(messageID: $0.messageID, chatID: $0.chatID, reason: $0.reason.rawValue, title: $0.title, body: $0.body)
            },
            openedChatID: request.chatID, closedOverlayOnOpen: closedOverlay,
            missingTaskOpenedDetails: missingTask, observedReconnecting: true,
            unavailable: [
                "macOS banner rendering, sound and Notification Center grouping",
                "the system permission sheet and System Settings authorization state",
                "a click delivered by Notification Center; the recorder replays the same open path",
                "window activation on clickthrough, which offscreen runs must not perform",
            ])
    }

    /// Replays the click path for a Task that is not in the active list. The page stays put and the
    /// Task's details open over it with Open Task off.
    private static func openMissingTask(_ alert: MessageAlert, in surface: Surface) async throws -> Bool {
        let fields: [String: String] = [
            "serverID": alert.serverID, "chatID": alert.chatID, "messageID": alert.messageID,
            "taskID": "nova-notify-missing-task", "reason": alert.reason.rawValue,
            "title": alert.title, "body": alert.body,
        ]
        let task = try JSONDecoder().decode(MessageAlert.self, from: JSONEncoder().encode(fields))
        let before = surface.client.destination
        lifetime.notifications.open(task)
        try await notifyWait("Show details for a Task outside the active list", seconds: 10) {
            (surface.activeDialog as? TaskDetailsDialog).map {
                !$0.openButton.isEnabled && !$0.status.isHidden && $0.status.stringValue.hasPrefix("Couldn’t read")
            } == true
        }
        guard let dialog = surface.activeDialog,
            (surface.window?.firstResponder as? NSView)?.isDescendant(of: dialog) == true
        else { throw Failure(reason: "Task details opened without keyboard focus") }
        guard surface.client.destination == before else { throw Failure(reason: "A missing Task moved the page") }
        surface.activeDialog?.dismiss()
        guard surface.activeDialog == nil else { throw Failure(reason: "Task details did not close") }
        return true
    }

    private static func posted(_ content: String, in surface: Surface) -> Bool {
        surface.client.messages?.contains { $0.content == content } == true
    }

    private static func menuItem(_ match: (NSMenuItem) -> Bool) throws -> NSMenuItem {
        for group in NSApp.mainMenu?.items ?? [] {
            if let item = group.submenu?.items.first(where: match) { return item }
        }
        throw Failure(reason: "Missing menu item")
    }

    private static func performMenu(_ item: NSMenuItem) throws {
        guard let menu = item.menu else { throw Failure(reason: "Detached menu item \(item.title)") }
        menu.update()
        guard item.isEnabled else { throw Failure(reason: "Disabled menu item \(item.title)") }
        menu.performActionForItem(at: menu.index(of: item))
    }

    private static func notifySignal(_ name: String, in output: URL) throws {
        try Data().write(to: output.appendingPathComponent(name))
    }

    private static func notifyWait(_ goal: String, seconds: Int, until done: () -> Bool) async throws {
        let deadline = ContinuousClock.now + .seconds(seconds)
        while !done() {
            guard ContinuousClock.now < deadline else { throw Failure(reason: goal) }
            try await Task.sleep(for: .milliseconds(25))
        }
    }
}
