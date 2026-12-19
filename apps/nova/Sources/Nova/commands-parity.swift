import AppKit
import NovaClient

extension Parity {
    private struct CommandReport: Encodable {
        let routes, activeRail: [String]
        let sidebarHidden: Bool
        let tabCount, openDecisions: Int
        let issue, task: String
        let drive: [Int]
        let activity: [String]
    }

    static func commands(_ surface: Surface, output: URL) async throws {
        let client = surface.client
        let scene = surface.scene
        let menu = surface.commands
        try await wait("Show sidebar on Home") {
            client.home.ready && client.connection == .live && surface.buttons.contains { $0.title == "#all" }
        }

        func key(_ text: String, code: UInt16, modifiers: NSEvent.ModifierFlags) throws -> NSEvent {
            guard let window = surface.window,
                let event = NSEvent.keyEvent(
                    with: .keyDown, location: .zero, modifierFlags: modifiers,
                    timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                    context: nil, characters: text, charactersIgnoringModifiers: text,
                    isARepeat: false, keyCode: code)
            else { throw Failure(reason: "Could not produce the key event") }
            return event
        }

        func shortcut(_ text: String, _ code: UInt16, _ modifiers: NSEvent.ModifierFlags) throws {
            let event = try key(text, code: code, modifiers: modifiers)
            guard NSApp.mainMenu?.performKeyEquivalent(with: event) == true else {
                throw Failure(reason: "Shortcut not handled: \(text)")
            }
        }

        try await checkBand(surface, output: output)
        let search = try target("Search", in: surface)
        let create = try target("New", in: surface)
        let row = try target("#all", in: surface)
        guard search.accessibilityLabel() == "Search", search.isAccessibilityEnabled(),
            create.accessibilityRole() == .popUpButton, create.accessibilityLabel() == "New",
            search.frame.maxX < create.frame.minX, create.frame.maxY <= row.frame.minY,
            surface.window?.makeFirstResponder(search) == true
        else { throw Failure(reason: "The sidebar header controls are missing or unreachable") }
        search.keyDown(with: try key("\r", code: 36, modifiers: []))
        guard let searchEditor = menu.search.currentEditor() as? NSTextView else {
            throw Failure(reason: "The Search button did not open the command menu from the keyboard")
        }
        searchEditor.doCommand(by: #selector(NSResponder.cancelOperation(_:)))
        guard menu.isHidden, surface.window?.firstResponder === search else {
            throw Failure(reason: "Canceling Search did not restore focus to the sidebar")
        }
        let toggleFrame = try target("Hide sidebar", in: surface).frame
        try press("Hide sidebar", in: surface)
        guard try target("Show sidebar", in: surface).frame == toggleFrame else {
            throw Failure(reason: "Hiding the sidebar moved the band")
        }
        guard !surface.buttons.contains(where: { ["Search", "New"].contains($0.title) }) else {
            throw Failure(reason: "The sidebar header is still exposed when hidden")
        }

        func enter(_ field: NSTextView, _ text: String) {
            field.insertText(text, replacementRange: field.selectedRange())
            menu.layoutSubtreeIfNeeded()
        }
        func openMenu() throws -> NSTextView {
            try shortcut("k", 40, .command)
            guard let editor = menu.search.currentEditor() as? NSTextView else {
                throw Failure(reason: "Command search did not accept input")
            }
            return editor
        }

        let editor = try openMenu()
        enter(editor, "Drive")
        guard let stack = menu.table.view(atColumn: 0, row: 1, makeIfNecessary: true) as? NSStackView,
            stack.arrangedSubviews.contains(where: { ($0 as? NSTextField)?.stringValue == "Drive" }),
            stack.arrangedSubviews.first is NSImageView, menu.headings == ["Navigation"],
            stack.visibleRect.height > 0, menu.highlighted == 0, menu.table.selectedRow == 1,
            menu.search.stringValue == "Drive"
        else { throw Failure(reason: "Missing Drive under its Navigation heading in the filtered menu") }
        try capture(surface, to: output.appendingPathComponent("nova-menu.png"))
        guard let cell = menu.search.cell as? NSSearchFieldCell, let window = editor.window else {
            throw Failure(reason: "Missing search field cell")
        }
        // Button and editor hit areas can overlap. Check the first rendered character against the icon.
        let button = cell.searchButtonRect(forBounds: menu.search.bounds)
        let glyph = editor.firstRect(forCharacterRange: NSRange(location: 0, length: 1), actualRange: nil)
        let first = menu.search.convert(window.convertFromScreen(glyph), from: nil)
        guard let icon = cell.searchButtonCell?.imageRect(forBounds: button),
            !icon.isEmpty, first.height > 0, first.minX >= icon.maxX
        else { throw Failure(reason: "Command text \(first), icon \(String(describing: cell.searchButtonCell?.imageRect(forBounds: button)))") }

        // Same sequence as the Electron command search review: arrows keep the query and focus,
        // the first Escape clears, typing resumes after an arrow, the second Escape closes.
        let route = client.destination
        editor.doCommand(by: #selector(NSResponder.moveDown(_:)))
        guard menu.search.stringValue == "Drive", menu.search.currentEditor() === editor,
            client.destination == route, !menu.isHidden,
            editor.accessibilityRole() == .comboBox, editor.isAccessibilityExpanded()
        else { throw Failure(reason: "An arrow key changed the query, focus or route") }
        editor.doCommand(by: #selector(NSResponder.cancelOperation(_:)))
        guard menu.search.stringValue.isEmpty, !menu.isHidden, menu.search.currentEditor() === editor,
            menu.table.numberOfRows > 1
        else { throw Failure(reason: "The first Escape did not clear the query and keep the menu open") }
        enter(editor, "i")
        editor.doCommand(by: #selector(NSResponder.moveDown(_:)))
        enter(editor, "n")
        guard menu.search.stringValue == "in", menu.search.currentEditor() === editor,
            menu.table.numberOfRows > 0, menu.highlighted == 0
        else { throw Failure(reason: "Typing after an arrow lost the query or highlight") }
        editor.doCommand(by: #selector(NSResponder.cancelOperation(_:)))
        guard menu.search.stringValue.isEmpty, !menu.isHidden else {
            throw Failure(reason: "Escape did not clear the second query")
        }
        editor.doCommand(by: #selector(NSResponder.cancelOperation(_:)))
        guard menu.isHidden, client.destination == route else {
            throw Failure(reason: "The second Escape did not close the menu in place")
        }

        // A blank query mixes groups. Headings never take the highlight, the pointer moves it
        // without taking focus from the field, and a query with no match consumes Return.
        let mixed = try openMenu()
        let lastRow = menu.table.numberOfRows - 1
        guard menu.headings.count > 1, menu.headings.first == "Navigation", menu.highlighted == 0,
            menu.table.selectedRow == 1, !menu.table.acceptsFirstResponder, menu.empty.isHidden
        else { throw Failure(reason: "The blank menu did not group its results under headings") }
        try capture(surface, to: output.appending(path: "nova-groups.png"))
        menu.table.hover?(lastRow)
        let hovered = menu.highlighted
        menu.table.hover?(0)
        guard hovered == lastRow - menu.headings.count, menu.table.selectedRow == lastRow,
            menu.highlighted == hovered, menu.search.currentEditor() === mixed
        else { throw Failure(reason: "Pointer hover missed a result, selected a heading or took focus") }
        enter(mixed, "zzzqx")
        mixed.doCommand(by: #selector(NSResponder.insertNewline(_:)))
        guard menu.table.numberOfRows == 0, !menu.empty.isHidden, menu.empty.stringValue == "No matching commands.",
            menu.highlighted == nil, !menu.isHidden, client.destination == route
        else { throw Failure(reason: "A query without matches did not show the empty state and keep the menu open") }
        mixed.doCommand(by: #selector(NSResponder.cancelOperation(_:)))
        guard menu.search.stringValue.isEmpty, menu.table.numberOfRows > 1, menu.empty.isHidden else {
            throw Failure(reason: "Escape did not recover from the empty state")
        }
        mixed.doCommand(by: #selector(NSResponder.cancelOperation(_:)))
        guard menu.isHidden else { throw Failure(reason: "The menu stayed open after the final Escape") }

        let reopened = try openMenu()
        enter(reopened, "Drive")
        reopened.doCommand(by: #selector(NSResponder.insertNewline(_:)))

        var routes: [String] = []
        var activeRail: [String] = []
        func values(_ name: String) -> [String] {
            scene.items.filter {
                $0.type == .value && $0.title == name && surface.bounds.contains($0.bounds)
            }.map(scene.text)
        }
        func visit(_ section: Section) async throws {
            try await wait("Open \(section.title)") {
                client.sections.current == section && (client.sections.rows != nil || client.sections.failed)
            }
            let selected = surface.buttons.filter {
                scene.controls[$0.tag].action == .section && $0.isAccessibilitySelected()
            }
            guard selected.count == 1, let rail = selected.first else {
                throw Failure(reason: "Expected one selected rail item")
            }
            _ = try target(rail.title, in: surface)
            activeRail.append(rail.title)
            _ = try target("Show sidebar", in: surface)
            guard !client.sections.failed, menu.isHidden,
                scene.controls.allSatisfy({ $0.action != .sidebar }), client.tabs.pages.count == 1,
                client.destination == .section(section), values("section") == [section.title],
                values("tab") == [section.title]
            else { throw Failure(reason: "Wrong section, sidebar or tab at \(section.title)") }
            routes.append(String(describing: section))
        }
        func find(_ title: String) throws -> String {
            while true {
                if client.sections.current == .activity {
                    if values("detail").contains(where: { $0.hasPrefix(title + "  ·  ") }) { return title }
                } else if values("entry").contains(title) { return title }
                let start = scene.sectionScroll
                surface.keyDown(with: try key("\u{F72D}", code: 121, modifiers: .function))
                guard scene.sectionScroll > start else { throw Failure(reason: "Missing \(title)") }
            }
        }

        try await visit(.drive)
        try shortcut("1", 18, [.command, .option])
        try await visit(.inbox)
        guard scene.items.contains(where: { $0.type == .text && $0.title == "Nothing needs you" }) else {
            throw Failure(reason: "Expected empty Inbox")
        }
        let open = client.sections.rows?.count ?? -1
        try shortcut("2", 19, [.command, .option])
        try await visit(.issues)
        let issue = try find("Ship avatar uploads end to end")
        try shortcut("3", 20, [.command, .option])
        try await visit(.tasks)
        let task = try find("Fix the sticky sidebar unread badge")
        try shortcut("4", 21, [.command, .option])
        try await visit(.drive)
        guard values("entry") == ["Haus", "Projects", "Captains"] else {
            throw Failure(reason: "Wrong Drive folders")
        }
        let drive = values("detail").map { $0 == "Empty" ? 0 : Int($0.prefix(while: \.isNumber)) ?? -1 }
        try shortcut("5", 23, [.command, .option])
        try await visit(.activity)
        let activity = try ["Blippy", "Tiny"].map(find)
        try press("Back", in: surface)
        try await visit(.drive)
        try capture(surface, to: output.appendingPathComponent("nova.png"))
        let report = CommandReport(
            routes: routes, activeRail: activeRail, sidebarHidden: scene.sidebarHidden,
            tabCount: client.tabs.pages.count,
            openDecisions: open, issue: issue, task: task, drive: drive, activity: activity)
        try shortcut("s", 1, [.command, .control])
        try press("#all", in: surface)
        try type("Keep this draft", in: surface)
        let selection = NSRange(location: 5, length: 4)
        surface.editor.setSelectedRange(selection)
        try shortcut("k", 40, .command)
        _ = NSApp.mainMenu?.performKeyEquivalent(with: try key("1", code: 18, modifiers: .command))
        guard let field = menu.search.currentEditor() as? NSTextView else {
            throw Failure(reason: "A tab shortcut moved typing behind the command menu")
        }
        field.doCommand(by: #selector(NSResponder.cancelOperation(_:)))
        guard menu.isHidden, surface.window?.firstResponder === surface.editor, surface.editor.selectedRange() == selection,
            client.draft.text == "Keep this draft"
        else {
            throw Failure(reason: "Closing the menu lost the draft or selection")
        }

        try shortcut("t", 17, .command)
        guard client.destination == .newTab, scene.newTabPage.field.currentEditor() != nil else {
            throw Failure(reason: "Command-T did not focus the new tab address")
        }
        try shortcut("w", 13, .command)
        guard surface.editor.string == "Keep this draft", surface.window?.firstResponder === surface.editor else {
            throw Failure(reason: "Closing the new tab lost the chat draft")
        }
        let newButton = try target("New", in: surface)
        guard let creation = surface.newTaskMenu(newButton),
            let item = creation.item(withTitle: "New task"), item.isEnabled
        else { throw Failure(reason: "The New menu did not offer New task") }
        creation.performActionForItem(at: creation.index(of: item))
        guard client.destination == .home, client.tabs.pages.count == 1,
            !surface.promptScroll.isHidden, surface.window?.firstResponder === surface.prompt
        else { throw Failure(reason: "New task did not focus the Home prompt in the current tab") }
        try JSONEncoder().encode(report).write(to: output.appendingPathComponent("nova.json"))
    }
}
