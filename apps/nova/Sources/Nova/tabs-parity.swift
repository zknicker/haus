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
            surface.buttons.filter { $0.title.hasPrefix("Tab #") }.map { String($0.title.dropFirst(5)) }
        }
        func shown(_ name: String) -> Bool {
            guard let chat = surface.client.selected else { return false }
            return surface.isReadingWindow && chat.name == name
                && surface.editor.placeholderString == "Message #\(name)" && !surface.editor.isHidden
        }
        func badge() -> String? {
            for item in surface.scene.items where item.type == .value && item.title == "unread" {
                if surface.client.channels[Int(item.value)].id == chatID {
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
        try await wait("Focus Nova in an unlocked macOS session") { surface.isReadingWindow }
        try await wait("Open a read #all") { shown("all") && surface.client.selected?.unreadCount == 0 }
        try type(draft, in: surface)
        try press("#product", in: surface, modifiers: .shift)
        guard shown("product"), titles() == ["all", "product"], surface.editor.stringValue.isEmpty else {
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
        try await wait("Show the live message, recover the focused draft and clear unread") {
            shown("all") && surface.editor.currentEditor()?.string == draft
                && surface.editor.currentEditor()?.selectedRange
                    == NSRange(location: draft.utf16.count, length: 0)
                && visible(in: surface, matching: [incoming]).count == 1
                && surface.client.selected?.unreadCount == 0 && badge() == nil
        }
        guard let chat = surface.client.selected, let name = chat.name,
            let row = visible(in: surface, matching: [incoming]).first
        else {
            throw Failure(reason: "Missing visible #all message")
        }
        try capture(surface, to: output.appendingPathComponent("nova.png"))
        let report = TabReport(
            chatId: chat.id, draft: surface.editor.stringValue, tabs: titles(),
            active: name, unread: chat.unreadCount, messageId: row.id)
        try JSONEncoder().encode(report).write(to: output.appendingPathComponent("nova.json"))
    }
}
