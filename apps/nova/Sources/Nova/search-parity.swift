import AppKit
import HausModels
import NovaClient

extension Parity {
    private struct SearchRequest: Decodable {
        let query, chatID, otherTitle, messageID, content: String
    }

    struct SearchReport: Encodable {
        let query, messageID, chatID, otherChatID, renderedText, highlightedBeforeJump: String
        let unfilteredIDs, filteredIDs: [String]
        let otherChatStatus: String
        let loadedBeforeJump, staleGuard, stableSelection, escapeClears, escapeCloses, focusRestored: Bool
        let fieldLabel, resultsLabel, panelLabel: String
    }

    static func search(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(SearchRequest.self, from: data)
        let panel = surface.chatSearch
        let client = surface.client
        guard let window = surface.window, client.chatID == request.chatID else {
            throw Failure(reason: "Search must start in #all")
        }
        let loadedBeforeJump = client.messages?.contains { $0.id == request.messageID } == true
        guard window.makeFirstResponder(surface.editor), window.firstResponder === surface.editor else {
            throw Failure(reason: "The composer did not take focus before Search")
        }

        try findShortcut(in: surface)
        guard !panel.isHidden, let editor = panel.search.currentEditor() as? NSTextView,
            window.firstResponder === editor, surface.accessibilityChildren()?.first as? NSView === panel
        else { throw Failure(reason: "Command-F did not open Search with the query focused") }
        editor.doCommand(by: #selector(NSResponder.cancelOperation(_:)))
        let escapeCloses = panel.isHidden && window.firstResponder === surface.editor
        guard escapeCloses else { throw Failure(reason: "Escape on an empty query did not close and restore focus") }

        try findShortcut(in: surface)
        guard let field = panel.search.currentEditor() as? NSTextView else { throw Failure(reason: "Search lost focus") }
        try await enter(request.query, in: field, panel: panel)
        let unfiltered = panel.results.map(\.id)
        guard unfiltered.contains(request.messageID),
            panel.results.allSatisfy({ $0.message.content.localizedCaseInsensitiveContains(request.query) })
        else { throw Failure(reason: "Unfiltered results lack the match or include non-matching text") }
        try highlight(request.messageID, in: panel, field: field)

        guard panel.filters.choose(panel.filters.time, id: ChatSearchFilter.Window.day.rawValue), panel.stale else {
            throw Failure(reason: "The Time filter did not start a new search")
        }
        field.doCommand(by: #selector(NSResponder.insertNewline(_:)))
        let staleGuard = !panel.isHidden && client.chatID == request.chatID
        try await settle(panel, "Apply the Time filter")
        let stableSelection = panel.highlighted.map { panel.results[$0].id } == request.messageID
        guard staleGuard, stableSelection else { throw Failure(reason: "Stale results opened or the highlight moved") }

        let otherChatID = panel.filters.chat.itemArray.first { $0.title == request.otherTitle }?.representedObject as? String
        guard let otherChatID, otherChatID != request.chatID, panel.filters.choose(panel.filters.chat, id: otherChatID),
            panel.filters.chat.titleOfSelectedItem == request.otherTitle
        else { throw Failure(reason: "Missing \(request.otherTitle) in the Chat filter") }
        try await settle(panel, "Apply the other Chat filter")
        let otherChatStatus = panel.status.stringValue
        guard panel.results.isEmpty, otherChatStatus.hasPrefix("No results for") else {
            throw Failure(reason: "Another Chat must not match: \(otherChatStatus)")
        }

        guard panel.filters.choose(panel.filters.chat, id: request.chatID), !panel.filters.clear.isHidden else {
            throw Failure(reason: "Could not filter to #all")
        }
        try await settle(panel, "Apply the #all filter")
        let filtered = panel.results.map(\.id)
        guard filtered.contains(request.messageID), panel.results.allSatisfy({ $0.message.chatID == request.chatID }) else {
            throw Failure(reason: "The #all filter returned another Chat")
        }

        field.doCommand(by: #selector(NSResponder.cancelOperation(_:)))
        let escapeClears = !panel.isHidden && panel.search.stringValue.isEmpty && panel.results.isEmpty
            && panel.pending == nil && panel.status.stringValue.hasPrefix("Search this Server")
        guard escapeClears, window.firstResponder === field else {
            throw Failure(reason: "Escape with a query must clear it and keep focus")
        }
        try await enter(request.query, in: field, panel: panel)
        try highlight(request.messageID, in: panel, field: field)
        let fieldLabel = panel.search.accessibilityLabel() ?? ""
        let resultsLabel = panel.table.accessibilityLabel() ?? ""
        let panelLabel = panel.accessibilityLabel() ?? ""
        guard fieldLabel == "Search messages", resultsLabel == "Search results", panelLabel == "Search",
            let row = panel.highlighted.flatMap({ panel.table.rowView(atRow: $0, makeIfNecessary: false) }),
            row.accessibilityLabel()?.contains(request.content) == true
        else { throw Failure(reason: "Search controls lack their accessible names") }
        let highlighted = panel.highlighted.map { panel.results[$0].id } ?? ""
        panel.layoutSubtreeIfNeeded()
        try surface.renderer.snapshot(surface.scene, time: surface.time, overlays: [
            surface.transcript.scroll, surface.editorScroll, panel,
        ]).write(to: output.appendingPathComponent("nova-search.png"))

        field.doCommand(by: #selector(NSResponder.insertNewline(_:)))
        guard panel.isHidden else { throw Failure(reason: "Return did not open the match") }
        try await wait("Jump to the matching message") {
            client.chatID == request.chatID && !client.isReading
                && visible(in: surface, matching: [request.content]).map(\.id) == [request.messageID]
        }
        let rendered = visible(in: surface, matching: [request.content])
        guard window.firstResponder === surface.editor else { throw Failure(reason: "Opening a match lost focus") }
        try capture(surface, to: output.appendingPathComponent("nova.png"))
        return SearchReport(
            query: request.query, messageID: rendered[0].id, chatID: request.chatID, otherChatID: otherChatID,
            renderedText: rendered[0].content, highlightedBeforeJump: highlighted,
            unfilteredIDs: unfiltered, filteredIDs: filtered, otherChatStatus: otherChatStatus,
            loadedBeforeJump: loadedBeforeJump, staleGuard: staleGuard, stableSelection: stableSelection,
            escapeClears: escapeClears, escapeCloses: escapeCloses, focusRestored: escapeCloses,
            fieldLabel: fieldLabel, resultsLabel: resultsLabel, panelLabel: panelLabel)
    }

    private static func findShortcut(in surface: Surface) throws {
        guard let window = surface.window,
            let event = NSEvent.keyEvent(
                with: .keyDown, location: .zero, modifierFlags: .command,
                timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                context: nil, characters: "f", charactersIgnoringModifiers: "f", isARepeat: false, keyCode: 3),
            NSApp.mainMenu?.performKeyEquivalent(with: event) == true
        else { throw Failure(reason: "Command-F was not handled") }
    }

    private static func enter(_ query: String, in field: NSTextView, panel: ChatSearchPanel) async throws {
        guard field.window?.firstResponder === field, field.string.isEmpty else {
            throw Failure(reason: "Expected an empty focused search field")
        }
        field.insertText(query, replacementRange: field.selectedRange())
        guard panel.search.stringValue == query, panel.stale else { throw Failure(reason: "Typing did not start a search") }
        try await settle(panel, "Read search results for \(query)")
    }

    private static func settle(_ panel: ChatSearchPanel, _ goal: String) async throws {
        try await wait(goal) { !panel.stale && !panel.failed && panel.table.alphaValue == 1 }
        guard panel.table.numberOfRows == panel.results.count else { throw Failure(reason: "The table missed results") }
    }

    /// Moves the highlight with Down Arrow, as a keyboard user would, until the target is highlighted.
    private static func highlight(_ id: String, in panel: ChatSearchPanel, field: NSTextView) throws {
        guard let target = panel.results.firstIndex(where: { $0.id == id }) else {
            throw Failure(reason: "The match is not among the results")
        }
        guard panel.highlighted == 0 else { throw Failure(reason: "Fresh results must highlight the first match") }
        for _ in 0..<target { field.doCommand(by: #selector(NSResponder.moveDown(_:))) }
        guard panel.highlighted == target, field.window?.firstResponder === field else {
            throw Failure(reason: "Arrow keys did not move the highlight")
        }
    }
}
