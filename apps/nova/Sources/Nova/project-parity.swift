import AppKit
import HausModels
import NovaClient

extension Parity {
    private struct ProjectRequest: Decodable {
        let name, marker, electronName: String
    }

    struct ProjectReport: Encodable {
        let chatId, name, messageId, history: String
        let tabsBefore, tabsArchived, tabsRestored: Int
        let promptFocused, createGated, unrelatedTabsKept, historyReadOnly, restored, focusReturned: Bool
        let electronProjectVisible: Bool
    }

    static func project(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(ProjectRequest.self, from: data)
        let client = surface.client
        guard let window = surface.window, client.canManageProjects else { throw Failure(reason: "Owner window") }
        try await wait("Show the Project Electron restored") { sidebarButton(request.electronName, in: surface) != nil }
        let prompt = try openProjectPrompt(surface)
        guard let editor = window.firstResponder as? NSTextView, editor.delegate === prompt.field else {
            throw Failure(reason: "New project did not focus its name field")
        }
        let gated = !prompt.create.isEnabled
        editor.insertText(request.name, replacementRange: editor.selectedRange())
        guard prompt.create.isEnabled, prompt.name == request.name else { throw Failure(reason: "Create stayed disabled") }
        let opened = client.tabs.pages.map(\.destination)
        editor.doCommand(by: #selector(NSResponder.insertNewline(_:)))
        guard prompt.saving else { throw Failure(reason: "Return failed to submit the Project name") }
        try await wait("Submit Project") { !prompt.saving }
        guard prompt.status.isHidden else { throw Failure(reason: prompt.status.stringValue) }
        try await wait("Create the Project and open it") {
            surface.activeDialog == nil && client.selected?.name == request.name
        }
        guard let chat = client.selected, chat.kind == .channel, !chat.isAll,
            client.tabs.pages.count == opened.count + 1,
            client.tabs.pages.map(\.destination).filter({ $0 != .chat(chat.id) }) == opened,
            sidebarButton(request.name, in: surface) != nil
        else { throw Failure(reason: "The new Project needs its own tab and sidebar row") }
        try await wait("Read the empty Project") { client.connection == .live && !client.isReading && client.messages != nil }
        try type(request.marker, in: surface)
        try press("Send", in: surface)
        try await wait("Deliver the Project message") {
            !client.draft.sending && client.messages?.contains { $0.content == request.marker } == true
        }
        guard let message = client.messages?.first(where: { $0.content == request.marker }) else {
            throw Failure(reason: "Missing delivered message")
        }
        let before = client.tabs.pages.map(\.destination)
        let row = try sidebarRow(request.name, in: surface)
        try runMenu("Archive project", surface.sidebarMenu(row), in: surface, focusing: row)
        try await wait("Archive removes only the Project's tab and row") {
            !client.chats.contains { $0.id == chat.id } && sidebarButton(request.name, in: surface) == nil
        }
        let archivedTabs = client.tabs.pages.map(\.destination)
        let kept = archivedTabs == before.filter { $0 != .chat(chat.id) }
        guard let all = surface.buttons.first(where: { $0.title == "#all" }) else { throw Failure(reason: "Missing #all") }
        try runMenu("Archived projects…", surface.sidebarMenu(all), in: surface, focusing: all)
        guard let panel = surface.activeDialog as? ProjectArchive, window.firstResponder === panel.list else {
            throw Failure(reason: "Archived projects did not focus its list")
        }
        try await wait("List the archived Project and read its history") {
            panel.selected?.id == chat.id && panel.history.string.contains(request.marker)
        }
        guard !panel.history.isEditable, panel.history.accessibilityLabel()?.hasSuffix("read only") == true,
            panel.list.accessibilityLabel() == "Archived projects"
        else { throw Failure(reason: "Archived history must be labeled and read-only") }
        let history = panel.history.string
        try snapshot(surface, panel, to: output.appendingPathComponent("nova-archive.png"))
        try hit(panel.restore, in: surface)
        try await wait("Restore the Project to the sidebar") {
            client.chats.contains { $0.id == chat.id } && sidebarButton(request.name, in: surface) != nil
                && !panel.rows.contains { $0.id == chat.id } && panel.status.stringValue.hasPrefix("Restored")
        }
        try chatKey(window.firstResponder as? NSView ?? panel, 53)
        let returned = surface.activeDialog == nil && window.firstResponder === all
        try capture(surface, to: output.appendingPathComponent("nova.png"))
        return ProjectReport(
            chatId: chat.id, name: request.name, messageId: message.id, history: history,
            tabsBefore: before.count, tabsArchived: archivedTabs.count, tabsRestored: client.tabs.pages.count,
            promptFocused: true, createGated: gated, unrelatedTabsKept: kept, historyReadOnly: true,
            restored: true, focusReturned: returned,
            electronProjectVisible: sidebarButton(request.electronName, in: surface) != nil)
    }

    private static func sidebarButton(_ name: String, in surface: Surface) -> TargetButton? {
        surface.buttons.first { $0.title == "#" + name && surface.sidebarRow($0)?.chat?.name == name }
    }

    private static func sidebarRow(_ name: String, in surface: Surface) throws -> TargetButton {
        guard let button = sidebarButton(name, in: surface) else { throw Failure(reason: "Missing #\(name) row") }
        return button
    }

    private static func openProjectPrompt(_ surface: Surface) throws -> ProjectPrompt {
        guard let new = surface.buttons.first(where: { surface.scene.controls[$0.tag].action == .newMenu }) else {
            throw Failure(reason: "Missing New menu")
        }
        try runMenu("New project", surface.newTaskMenu(new), in: surface, focusing: new)
        guard let prompt = surface.activeDialog as? ProjectPrompt,
            surface.hitTest(surface.convert(CGPoint(x: 2, y: 2), to: surface.superview)) === prompt
        else { throw Failure(reason: "New project must cover the page") }
        return prompt
    }

    private static func runMenu(_ title: String, _ menu: NSMenu?, in surface: Surface, focusing: NSView) throws {
        guard surface.window?.makeFirstResponder(focusing) == true,
            let menu, let index = menu.items.firstIndex(where: { $0.title == title && $0.isEnabled })
        else { throw Failure(reason: "Missing menu item \(title)") }
        menu.performActionForItem(at: index)
    }

    private static func snapshot(_ surface: Surface, _ panel: NSView, to url: URL) throws {
        let png = try surface.renderer.snapshot(
            surface.scene, time: surface.time, overlays: [surface.transcript.scroll, surface.editorScroll, panel])
        try png.write(to: url)
    }
}
