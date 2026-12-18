import AppKit
import NovaClient

extension Parity {
    private struct SidebarReport: Encodable {
        let projects, captains: [String]
        let folder: String
        let members: [String]
    }

    static func sidebar(_ surface: Surface, folder: String, restore: Bool, output: URL) async throws {
        guard let window = surface.window else { throw Failure(reason: "Missing native window") }
        let sidebar = surface.client.sidebar
        let path = output.appendingPathComponent("nova.json")
        func rows() -> [TargetButton] {
            surface.buttons.filter { button in
                guard let row = surface.sidebarRow(button), button.isEnabled,
                    surface.bounds.contains(button.frame)
                else { return false }
                switch row {
                case .tasks, .task: return false
                default: break
                }
                let center = CGPoint(x: button.frame.midX, y: button.frame.midY)
                return surface.hitTest(surface.convert(center, to: surface.superview)) === button
            }.sorted { $0.frame.minY < $1.frame.minY }
        }
        try await wait("Load the two Captain chats and their folders") {
            surface.client.home.ready && window.isVisible && surface.submissions > 0
                && surface.client.connection == .live
                && sidebar.canFile
                && rows().filter { surface.sidebarRow($0)?.chat?.captainID != nil }.count == 2
        }
        guard surface.prompt.string.isEmpty else { throw Failure(reason: "Unexpected Home input") }
        if !restore {
            let initial = rows().map(\.title)
            guard initial.prefix(5) == ["#all", "#ui-gallery", "#product", "#automations", "Captains"],
                initial.count == 7, sidebar.folders?.folders.isEmpty == true
            else { throw Failure(reason: "Unexpected initial sidebar \(initial)") }
            for (index, cancel) in [(1, true), (1, false), (5, false)] {
                guard window.makeFirstResponder(rows()[index]) else { throw Failure(reason: "Focus row") }
                let end: (UInt16, String) = cancel ? (53, "\u{1b}") : (49, " ")
                for (code, text): (UInt16, String) in [(49, " "), (125, "\u{F701}"), end] {
                    guard
                        let event = NSEvent.keyEvent(
                            with: .keyDown, location: .zero, modifierFlags: [],
                            timestamp: ProcessInfo.processInfo.systemUptime,
                            windowNumber: window.windowNumber,
                            context: nil, characters: text, charactersIgnoringModifiers: text,
                            isARepeat: false,
                            keyCode: code)
                    else { throw Failure(reason: "Missing key") }
                    window.sendEvent(event)
                }
                guard (window.firstResponder as? TargetButton)?.title == initial[index],
                    rows()[cancel ? index : index + 1].title == initial[index], sidebar.lifted == nil,
                    !cancel || rows().map(\.title) == initial
                else { throw Failure(reason: "Keyboard move lost the selected row \(initial[index])") }
            }
            try capture(surface, to: output.appendingPathComponent("nova-ordered.png"))
            try openInBackground(surface, rows().first { $0.title == "#product" }, window: window)
            try await fileBlippy(rows(), window: window, name: folder)
        }
        let projects = rows().compactMap { surface.sidebarRow($0)?.chat }.filter { $0.kind == .channel }
        try await wait("Show the saved Projects and the filed Captain") {
            rows().map(\.title) == [
                "#all", "#product", "#ui-gallery", "#automations", "Captains", "Tiny", folder, "Blippy",
            ]
        }
        guard let saved = sidebar.folders?.folders.first, saved.name == folder,
            let blippy = rows().last.flatMap({ surface.sidebarRow($0)?.chat?.captainID }),
            saved.agentIDs == [blippy], let last = rows().last
        else { throw Failure(reason: "The saved folder did not contain Blippy") }
        if restore {
            defer { preferences.removePersistentDomain(forName: profile) }
            try capture(surface, to: output.appendingPathComponent("nova-restored.png"))
            guard let folderRow = rows().first(where: { $0.title == folder }),
                let menu = surface.sidebarMenu(folderRow), let item = menu.item(withTitle: "Delete folder")
            else { throw Failure(reason: "Missing folder actions") }
            let filed = last.title
            menu.performActionForItem(at: menu.index(of: item))
            try await wait("Remove the folder and show both Captains") {
                sidebar.folders?.folders.isEmpty == true && rows().count == 7
            }
            let captains = rows().filter { surface.sidebarRow($0)?.chat?.captainID != nil }.map(\.title)
            let report = SidebarReport(
                projects: projects.compactMap(\.name), captains: captains,
                folder: saved.name, members: [filed])
            try capture(surface, to: output.appendingPathComponent("nova.png"))
            try JSONEncoder().encode(report).write(to: path)
        }
    }

    /// The menu item and Command-Return each add a background tab and keep the page and row focus.
    static func openInBackground(_ surface: Surface, _ button: TargetButton?, window: NSWindow) throws {
        let client = surface.client
        guard let button, let row = surface.sidebarRow(button), let destination = row.destination,
            let menu = surface.sidebarMenu(button), menu.item(withTitle: "Open") != nil,
            let item = menu.item(withTitle: "Open in new tab"), window.makeFirstResponder(button),
            let key = NSEvent.keyEvent(
                with: .keyDown, location: .zero, modifierFlags: .command,
                timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                context: nil, characters: "\r", charactersIgnoringModifiers: "\r", isARepeat: false,
                keyCode: 36)
        else { throw Failure(reason: "Missing background tab actions") }
        let count = client.tabs.pages.count, active = client.tabs.active
        menu.performActionForItem(at: menu.index(of: item))
        window.sendEvent(key)
        let opened = client.tabs.pages.map(\.destination)
        guard opened.count == count + 2, client.tabs.active == active,
            opened[(active + 1)...(active + 2)].allSatisfy({ $0 == destination }),
            window.firstResponder === button
        else { throw Failure(reason: "Background tabs changed the page or lost row focus") }
        client.navigate(.close(active + 2))
        client.navigate(.close(active + 1))
        guard client.tabs.pages.count == count else { throw Failure(reason: "Could not close test tabs") }
    }

    private static func fileBlippy(_ rows: [TargetButton], window: NSWindow, name: String) async throws {
        guard let button = rows.first(where: { $0.title == "Blippy" }),
            let event = NSEvent.mouseEvent(
                with: .rightMouseDown, location: button.convert(.zero, to: nil),
                modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
                windowNumber: window.windowNumber, context: nil, eventNumber: 1, clickCount: 1, pressure: 1),
            let menu = button.menu(for: event)?.item(withTitle: "Move to folder")?.submenu,
            let item = menu.item(withTitle: "New folder…")
        else { throw Failure(reason: "Missing Captain menu") }
        menu.performActionForItem(at: menu.index(of: item))
        try await wait("Open the new folder sheet") { window.attachedSheet?.isVisible == true }
        guard let sheet = window.attachedSheet, let field = sheet.initialFirstResponder as? NSTextField,
            sheet.makeFirstResponder(field), let editor = field.currentEditor(),
            let create = sheet.defaultButtonCell?.controlView as? NSButton, create.title == "Create"
        else { throw Failure(reason: "Missing new folder field or Create button") }
        editor.insertText(name)
        create.performClick(nil)
    }
}
