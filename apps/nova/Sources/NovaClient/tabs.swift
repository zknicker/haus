import Foundation

package enum Destination: Hashable, Sendable, Codable {
    case home
    case section(Section)
    case chat(String)
    case task(String)
    /// The browser start page. Its tab never records a web address.
    case newTab
}

package enum Navigation {
    case go(Destination)
    case open(Destination, background: Bool)
    /// Appends a new tab page at the end of the row and selects it.
    case newTab
    case select(Int)
    case close(Int)
    /// Moves the tab at `from` so it ends at index `to`. The active tab stays active.
    case move(from: Int, to: Int)
    case reopen, back, forward
}

package struct Tabs {
    // Match Electron's per-tab history and per-window reopen limits.
    private static let historyLimit = 50
    private static let closedLimit = 20

    package struct Page: Codable {
        package let id: UUID
        var past: [Destination] = []
        package var destination: Destination
        var future: [Destination] = []

        init(id: UUID = UUID(), destination: Destination) {
            self.id = id
            self.destination = destination
        }

        mutating func pruneHistory(_ ids: Set<Destination>) {
            past.removeAll { !ids.contains($0) }
            future.removeAll { !ids.contains($0) }
        }
    }

    package private(set) var pages: [Page] = []
    package private(set) var active = 0
    private var closed: [(Int, Page)] = []
    private var nextInsertion: Int?
    package var current: Page? { pages.isEmpty ? nil : pages[active] }
    package var canReopen: Bool { !closed.isEmpty }
    package var canBack: Bool { current?.past.isEmpty == false }
    package var canForward: Bool { current?.future.isEmpty == false }

    mutating func reconcile(_ available: [Destination]) {
        guard let first = available.first else {
            self = Tabs()
            return
        }
        let ids = Set(available)
        for index in pages.indices.reversed() {
            if ids.contains(pages[index].destination) {
                pages[index].pruneHistory(ids)
            } else {
                pages.remove(at: index)
                if index < active { active -= 1 }
                nextInsertion = nil
            }
        }
        closed.removeAll { !ids.contains($0.1.destination) }
        for index in closed.indices { closed[index].1.pruneHistory(ids) }
        if pages.isEmpty { pages.append(Page(destination: first)) }
        active = min(active, pages.count - 1)
    }

    mutating func navigate(_ action: Navigation) {
        guard var page = current else { return }
        switch action {
        case .go(let id):
            nextInsertion = nil
            guard page.destination != id else { return }
            let past = (page.past + [page.destination]).suffix(Self.historyLimit - 1)
            page.past = Array(past)
            page.destination = id
            page.future = []
            pages[active] = page
        case .open(let id, let background):
            let insertion = nextInsertion ?? active + 1
            pages.insert(Page(destination: id), at: insertion)
            nextInsertion = background ? insertion + 1 : nil
            if !background { active = insertion }
        case .newTab:
            nextInsertion = nil
            pages.append(Page(destination: .newTab))
            active = pages.count - 1
        case .back:
            guard let id = page.past.popLast() else { return }
            page.future.append(page.destination)
            page.destination = id
            pages[active] = page
        case .forward:
            guard let id = page.future.popLast() else { return }
            page.past.append(page.destination)
            page.destination = id
            pages[active] = page
        case .select(let index):
            nextInsertion = nil
            if pages.indices.contains(index) { active = index }
        case .close(let index):
            nextInsertion = nil
            guard pages.indices.contains(index) else { return }
            // The window's last tab leaves a fresh Home behind; a lone Home stays.
            if pages.count == 1 {
                guard page.destination != .home else { return }
                pages.append(Page(destination: .home))
            }
            closed.append((index, pages.remove(at: index)))
            if closed.count > Self.closedLimit { closed.removeFirst() }
            if index < active || active == pages.count { active -= 1 }
        case .move(let from, let to):
            nextInsertion = nil
            guard from != to, pages.indices.contains(from), pages.indices.contains(to) else { return }
            let activeID = page.id
            pages.insert(pages.remove(at: from), at: to)
            active = pages.firstIndex { $0.id == activeID }!
        case .reopen:
            nextInsertion = nil
            guard let (index, tab) = closed.popLast() else { return }
            active = min(index, pages.count)
            pages.insert(tab, at: active)
        }
    }
}

extension Tabs {
    package struct Snapshot: Codable {
        package var pages: [Page]
        package var active: Int
    }

    package var snapshot: Snapshot { Snapshot(pages: pages, active: active) }

    // Rebuild from untrusted saved state: drop duplicate ids, cap history, then prune to what exists.
    mutating func restore(_ snapshot: Snapshot, available: [Destination]) {
        var seen = Set<UUID>()
        let limit = Self.historyLimit - 1
        self = Tabs()
        pages = snapshot.pages.filter { seen.insert($0.id).inserted }.map { page in
            var page = page
            page.past = Array(page.past.suffix(limit))
            page.future = Array(page.future.suffix(limit))
            return page
        }
        active = max(0, min(snapshot.active, pages.count - 1))
        reconcile(available)
    }

    // Removes a page without losing its history. An emptied window falls back to Home.
    mutating func detach(_ id: UUID) -> Page? {
        guard let index = pages.firstIndex(where: { $0.id == id }) else { return nil }
        let page = pages.remove(at: index)
        nextInsertion = nil
        if pages.isEmpty {
            pages = [Page(destination: .home)]
            active = 0
        } else if index < active || active == pages.count {
            active -= 1
        }
        return page
    }

    mutating func adopt(_ page: Page, at index: Int, available: [Destination]) {
        var page = page
        page.pruneHistory(Set(available))
        let index = max(0, min(index, pages.count))
        pages.insert(page, at: index)
        active = index
        nextInsertion = nil
    }
}
