import AppKit

extension Parity {
    private struct TabReport: Encodable {
        let chatId, draft: String
        let tabs: [String]
        let active: String
        let unread: Int
        let messageId: String
    }

    static func tabs(_ surface: Surface, chatID: String, draft: String, incoming: String, output: URL)
        async throws
    {
        func titles() -> [String] {
            surface.buttons.compactMap { button in
                guard surface.scene.controls[button.tag].action == .selectTab else { return nil }
                return String(button.title.dropFirst(button.title.hasPrefix("Tab #") ? 5 : 4))
            }
        }
        func shown(_ name: String) -> Bool {
            guard let chat = surface.client.selected else { return false }
            return surface.isReadingWindow && surface.client.tabs.active == (name == "all" ? 0 : 1)
                && chat.name == name
                && surface.editor.accessibilityLabel() == "Message #\(name)" && !surface.editorScroll.isHidden
        }
        func badge() -> String? {
            for item in surface.scene.items where item.type == .value && item.title == "unread" {
                if surface.scene.rows[Int(item.value)].chat?.id == chatID {
                    return surface.scene.text(item)
                }
            }
            return nil
        }
        func signal(_ file: String) throws {
            try chatID.write(to: output.appendingPathComponent(file), atomically: true, encoding: .utf8)
        }

        NSApp.activate()
        surface.window?.makeKeyAndOrderFront(nil)
        try await wait("Focus Nova in an unlocked macOS session") {
            surface.isReadingWindow && surface.submissions > 0
        }
        try await wait("Open a read #all") { shown("all") && surface.client.selected?.unreadCount == 0 }
        try type(draft, in: surface)
        try press("#product", in: surface, modifiers: .shift)
        guard shown("product"), titles() == ["all", "product"], surface.editor.string.isEmpty else {
            throw Failure(reason: "Shift-click must show a second tab with its own composer")
        }
        try press("#automations", in: surface)
        guard shown("automations"), titles() == ["all", "automations"] else {
            throw Failure(reason: "Click must navigate in place")
        }
        try press("Back", in: surface)
        try await wait("Back in tab two") {
            shown("product") && titles() == ["all", "product"] && !surface.client.isReading
        }
        guard badge() == nil else { throw Failure(reason: "Unexpected preexisting #all badge") }
        try signal("tabs-ready")
        try await wait("Keep #all unread while showing #product") { shown("product") && badge() == "1" }
        try capture(surface, to: output.appendingPathComponent("nova-hidden.png"))
        try signal("tabs-unread")
        try await wait("Verify Server cursor before switching back") {
            (try? String(contentsOf: output.appendingPathComponent("tabs-reveal"), encoding: .utf8)) == chatID
        }
        guard shown("product"), badge() == "1" else {
            throw Failure(reason: "Lost focus or unread before reveal")
        }
        try press("Tab #all", in: surface)
        do {
            try await wait("See the new message in #all") {
                visible(in: surface, matching: [incoming]).count == 1
            }
            try await wait("Clear the #all badge on receipt") {
                surface.client.selected?.unreadCount == 0 && badge() == nil
            }
            guard shown("all"), surface.client.tabs.pages.count == 2,
                surface.window?.firstResponder === surface.editor, surface.editor.string == draft,
                surface.editor.selectedRange() == NSRange(location: draft.utf16.count, length: 0)
            else { throw Failure(reason: "Expected #all with the restored draft focused at the end") }
        } catch {
            try capture(surface, to: output.appendingPathComponent("nova-failed.png"))
            guard surface.isReadingWindow else { throw Failure(reason: "Lost Mac focus during reveal") }
            throw error
        }
        guard let chat = surface.client.selected, let name = chat.name,
            visible(in: surface, matching: [incoming]).count == 1,
            let row = visible(in: surface, matching: [incoming]).first
        else {
            throw Failure(reason: "Missing visible #all message")
        }
        try capture(surface, to: output.appendingPathComponent("nova.png"))
        let report = TabReport(
            chatId: chat.id, draft: surface.editor.string, tabs: titles(),
            active: name, unread: chat.unreadCount, messageId: row.id)
        try JSONEncoder().encode(report).write(to: output.appendingPathComponent("nova.json"))
    }
}
