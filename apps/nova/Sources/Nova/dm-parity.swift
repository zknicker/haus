import AppKit
import NovaClient

extension Parity {
    private struct DMRequest: Decodable {
        let agentID, chatID, name, content: String
    }

    struct DMOpening: Encodable {
        struct Field: Encodable, Equatable {
            let label, value: String
        }
        let menu: [String]
        let fields: [Field]
        let messages: Int
        let focusRestored: Bool
    }

    struct DMReport: Encodable {
        let agentID, chatID, messageID: String
        let before, after: DMOpening
    }

    /// Opens the Captain's profile from its sidebar menu with an empty DM, sends the
    /// first DM message, then opens it again from the same menu.
    static func dm(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(DMRequest.self, from: data)
        let client = surface.client
        try await wait("Show the Captain row") { captainRow(request.agentID, in: surface) != nil }
        guard let row = captainRow(request.agentID, in: surface), row.title == request.name,
            surface.sidebarRow(row)?.chat?.id == request.chatID, client.selected?.isAll == true
        else { throw Failure(reason: "The sidebar row does not name the seeded Captain's DM") }
        let before = try await profileFromMenu(request, focused: true, in: surface, output: output)
        guard before.messages == 0 else { throw Failure(reason: "Expected an empty DM before the first message") }

        try hit(try reachable(request.agentID, in: surface), in: surface)
        try await wait("Open the empty DM") {
            client.selected?.id == request.chatID && !client.isReading && client.messages?.isEmpty == true
        }
        try type(request.content, in: surface)
        try press("Send", in: surface)
        try await wait("Deliver the first DM message") {
            !client.draft.sending && surface.transcript.rows.contains { $0.message.posted?.content == request.content }
        }
        guard let sent = surface.transcript.rows.first(where: { $0.message.posted?.content == request.content }),
            let message = sent.message.posted, message.chatID == request.chatID
        else { throw Failure(reason: "The first DM message did not land in the Captain's DM") }
        let after = try await profileFromMenu(request, focused: false, in: surface, output: output)
        guard after.fields == before.fields, after.messages == 1, client.selected?.id == request.chatID else {
            throw Failure(reason: "The profile or page changed after the first DM message")
        }
        return DMReport(agentID: request.agentID, chatID: request.chatID, messageID: message.id,
            before: before, after: after)
    }

    private static func profileFromMenu(_ request: DMRequest, focused: Bool, in surface: Surface, output: URL)
        async throws -> DMOpening
    {
        let row = try reachable(request.agentID, in: surface)
        guard let window = surface.window, !focused || window.makeFirstResponder(row) else {
            throw Failure(reason: "Could not focus the Captain row")
        }
        let prior = window.firstResponder
        let center = CGPoint(x: row.frame.midX, y: row.frame.midY)
        let page = surface.client.destination
        guard let event = NSEvent.mouseEvent(with: .rightMouseDown, location: surface.convert(center, to: nil),
                modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                context: nil, eventNumber: 0, clickCount: 1, pressure: 1),
            let menu = row.menu(for: event), let item = menu.item(withTitle: "Profile"), item.isEnabled
        else { throw Failure(reason: "The Captain menu has no enabled Profile item") }
        let titles = menu.items.filter { !$0.isSeparatorItem }.map(\.title)
        menu.performActionForItem(at: menu.index(of: item))
        guard let panel = surface.openCaptainProfile, panel.agentID == request.agentID,
            window.firstResponder === panel.done, panel.done.nextKeyView === panel.keyLoop.first, panel.keyLoop.count == 5,
            surface.hitTest(surface.convert(center, to: surface.superview)) === panel,
            (surface.accessibilityChildren() as? [NSView]) == [panel]
        else { throw Failure(reason: "Profile did not open as a modal with Done focused") }
        try await wait("Load the Captain's profile") { panel.profile != nil }
        guard let profile = panel.profile, profile.agentID == request.agentID, profile.name == request.name,
            surface.client.destination == page, panel.accessibilityRole() == .group,
            panel.accessibilitySubrole() == .dialog, panel.accessibilityLabel() == "Captain", panel.heading.stringValue == request.name
        else { throw Failure(reason: "The profile names the wrong Captain or moved the page") }
        let fields = try visibleFields(panel)
        try captureProfile(surface, panel: panel, to: output.appendingPathComponent(focused ? "nova-empty.png" : "nova.png"))
        if focused {
            try chatKey(panel.done, 53)
        } else {
            try hit(panel.done, in: surface)
        }
        guard panel.superview == nil, surface.openCaptainProfile == nil, window.firstResponder === prior else {
            throw Failure(reason: "Closing the profile did not return focus")
        }
        let count = surface.client.selected?.id == request.chatID ? surface.client.messages?.count ?? -1 : 0
        return .init(menu: titles, fields: fields, messages: count, focusRestored: true)
    }

    private static func visibleFields(_ panel: CaptainProfilePanel) throws -> [DMOpening.Field] {
        let fields = panel.rows.compactMap { row -> DMOpening.Field? in
            guard !row.value.isHiddenOrHasHiddenAncestor, panel.card.contains(row.value.frame),
                panel.card.contains(row.label.frame), let label = row.value.accessibilityLabel(),
                label == row.label.stringValue, !row.value.stringValue.isEmpty
            else { return nil }
            return .init(label: label, value: row.value.stringValue)
        }
        guard fields.map(\.label) == CaptainProfilePanel.labels, panel.card.contains(panel.done.frame),
            panel.bounds.contains(panel.card), panel.status.isHidden
        else { throw Failure(reason: "Profile fields are missing, unlabeled or outside the card") }
        return fields
    }

    private static func captureProfile(_ surface: Surface, panel: CaptainProfilePanel, to url: URL) throws {
        let ids = Set(surface.buttons.compactMap(\.identifier))
        guard ids.count == surface.buttons.count else { throw Failure(reason: "Duplicate or missing control identity") }
        let png = try surface.renderer.snapshot(
            surface.scene, time: surface.time,
            overlays: [surface.transcript.scroll, surface.transcript.engagement, surface.transcript.latest,
                       surface.editorScroll, surface.files, panel])
        try png.write(to: url)
    }

    private static func captainRow(_ agentID: String, in surface: Surface) -> TargetButton? {
        surface.buttons.first { button in
            surface.sidebarRow(button)?.chat?.captainID == agentID && button.isEnabled
                && surface.bounds.contains(button.frame)
        }
    }

    private static func reachable(_ agentID: String, in surface: Surface) throws -> TargetButton {
        guard let row = captainRow(agentID, in: surface),
            surface.hitTest(surface.convert(CGPoint(x: row.frame.midX, y: row.frame.midY), to: surface.superview))
                === row
        else { throw Failure(reason: "The Captain row is covered") }
        return row
    }
}
