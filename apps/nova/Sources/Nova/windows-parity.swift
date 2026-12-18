import AppKit
import NovaClient

extension Parity {
    private struct WindowReport: Codable, Equatable {
        let ids: [UUID]
        let chats: [String]
        let active: Int
        let draft: String
    }

    static func windows(_ first: Surface, draft: String, second: String, output: URL, restore: Bool) async throws {
        func ready(_ surface: Surface) -> Bool {
            surface.client.workspaceReady == nil && surface.client.connection == .live
        }
        func open(_ name: String, in surface: Surface) throws {
            let button = try target(name, in: surface)
            _ = surface.window?.makeFirstResponder(button)
            try chatKey(button, 36, flags: .shift)
            guard surface.client.selected?.sidebarTitle == name, surface.editor.string.isEmpty else {
                throw Failure(reason: "Shift-Return did not show a fresh editor for " + name)
            }
        }
        try await wait("Start workspace") { ready(first) }
        if !restore {
            guard let window = first.window else { throw Failure(reason: "Missing workspace window") }
            try openInBackground(first, target("#product", in: first), window: window)
            try press("#all", in: first)
            try type(draft, in: first)
            try open("#automations", in: first)
            try open("#product", in: first)
            try type(second, in: first)
            guard let moving = first.client.tabs.current?.id else { throw Failure(reason: "No selected tab") }
            first.navigate(.move(from: 2, to: 0))
            guard first.client.tabs.active == 0, first.editor.string == second,
                first.reorderTab(moving, insertion: 3), first.client.tabs.active == 2,
                first.client.tabs.current?.id == moving else { throw Failure(reason: "Reorder lost tab identity") }
            let tab = try target("Tab #product", in: first)
            guard let menu = first.tabMenu(tab), let move = menu.item(withTitle: "Move to new window"),
                move.isEnabled else { throw Failure(reason: "Missing tab transfer action") }
            menu.performActionForItem(at: menu.index(of: move))
        }
        try await wait("Both windows should have a selected chat") {
            lifetime.surfaces.count == 2 && lifetime.surfaces.allSatisfy {
                ready($0) && $0.client.selected != nil && !$0.client.isReading && $0.client.messages != nil
            }
        }
        let other = lifetime.surfaces[1]
        if !restore {
            try press("Tab #all", in: first)
            try open("#all", in: other)
            try press("Tab #product", in: other)
        }
        try await wait("Recover focused editors") {
            first.editor.string == draft && other.editor.string == second
                && first.window?.firstResponder === first.editor && other.window?.firstResponder === other.editor
        }
        func report(_ surface: Surface) throws -> WindowReport {
            let tabs = surface.client.tabs
            let names = try tabs.pages.map { page -> String in
                guard case .chat(let id) = page.destination,
                    let name = surface.client.chats.first(where: { $0.id == id })?.name,
                    try target("Tab #" + name, in: surface).isAccessibilitySelected() == (tabs.current?.id == page.id)
                else { throw Failure(reason: "Missing or incorrectly selected tab") }
                return name
            }
            return WindowReport(ids: tabs.pages.map(\.id), chats: names, active: tabs.active, draft: surface.editor.string)
        }
        let states = try [report(first), report(other)]
        guard states.map(\.chats) == [["all", "automations"], ["product", "all"]],
            states.map(\.active) == [0, 0], Set(states.flatMap(\.ids)).count == 4
        else { throw Failure(reason: "Wrong tab order or selection") }
        let initial = output.appending(path: "nova-before.json")
        if restore {
            guard states == (try JSONDecoder().decode([WindowReport].self, from: Data(contentsOf: initial)))
            else { throw Failure(reason: "Workspace lost tab IDs, selection or drafts on relaunch") }
            try capture(first, to: output.appending(path: "nova.png"))
            try capture(other, to: output.appending(path: "nova-second.png"))
            try JSONEncoder().encode(states).write(to: output.appending(path: "nova.json"))
            guard let moving = first.client.tabs.current?.id else { throw Failure(reason: "Missing restored tab") }
            guard let row = first.sidebarRow(try target("#all", in: first)) else { throw Failure(reason: "Missing #all") }
            first.openSidebarRow(row, background: true)
            guard !first.moveTab(id: moving, to: other, at: 0),
                first.client.tabs.pages.count == 3, first.editor.string == draft, other.editor.string == second
            else { throw Failure(reason: "A transfer took the draft away from a duplicate tab") }
            try press("Blippy", in: other)
            try await wait("Render Captain tab avatar") {
                guard !other.client.isReading, other.client.messages != nil,
                    let mark = other.scene.items.first(where: { $0.type == .photo && $0.title == "captain" }),
                    let image = other.scene.photo(mark) else { return false }
                return other.scene.items.contains {
                    $0.type == .photo && $0.title == "sidebar-avatar" && other.scene.photo($0) === image
                }
            }
            try capture(other, to: output.appending(path: "nova-captain.png"))
        } else {
            try JSONEncoder().encode(states).write(to: initial)
            try lifetime.saveWorkspace()
        }
    }
}
