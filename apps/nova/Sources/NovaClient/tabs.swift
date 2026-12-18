import Foundation

package enum Destination: Hashable, Sendable {
    case home
    case section(Section)
    case chat(String)
    case task(String)
}

package enum Navigation {
    case go(Destination)
    case open(Destination, background: Bool)
    case select(Int)
    case close(Int)
    case reopen, back, forward
}

package struct Tabs {
    // Match Electron's per-tab history and per-window reopen limits.
    private static let historyLimit = 50, closedLimit = 20

    package struct Page {
        package let id = UUID()
        var past: [Destination] = []
        package var destination: Destination
        var future: [Destination] = []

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
            guard pages.count > 1, pages.indices.contains(index) else { return }
            closed.append((index, pages.remove(at: index)))
            if closed.count > Self.closedLimit { closed.removeFirst() }
            if index < active || active == pages.count { active -= 1 }
        case .reopen:
            nextInsertion = nil
            guard let (index, tab) = closed.popLast() else { return }
            active = min(index, pages.count)
            pages.insert(tab, at: active)
        }
    }
}
