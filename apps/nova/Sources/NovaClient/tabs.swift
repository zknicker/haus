package enum Navigation {
    case go(String)
    case open(String, background: Bool)
    case select(Int)
    case close(Int)
    case reopen, back, forward
}

package struct Tabs {
    // Match Electron's per-tab history and per-window reopen limits.
    private static let historyLimit = 50, closedLimit = 20

    package struct Page {
        var past: [String] = []
        package var id: String
        var future: [String] = []

        mutating func pruneHistory(_ ids: Set<String>) {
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

    mutating func reconcile(_ channels: [String]) {
        guard let first = channels.first else {
            self = Tabs()
            return
        }
        let ids = Set(channels)
        for index in pages.indices.reversed() {
            if ids.contains(pages[index].id) {
                pages[index].pruneHistory(ids)
            } else {
                pages.remove(at: index)
                if index < active { active -= 1 }
                nextInsertion = nil
            }
        }
        closed.removeAll { !ids.contains($0.1.id) }
        for index in closed.indices { closed[index].1.pruneHistory(ids) }
        if pages.isEmpty { pages.append(Page(id: first)) }
        active = min(active, pages.count - 1)
    }

    mutating func navigate(_ action: Navigation) {
        guard var page = current else { return }
        switch action {
        case .go(let id):
            nextInsertion = nil
            guard page.id != id else { return }
            let past = (page.past + [page.id]).suffix(Self.historyLimit - 1)
            pages[active] = Page(past: Array(past), id: id)
        case .open(let id, let background):
            let insertion = nextInsertion ?? active + 1
            pages.insert(Page(id: id), at: insertion)
            nextInsertion = background ? insertion + 1 : nil
            if !background { active = insertion }
        case .back:
            guard let id = page.past.popLast() else { return }
            page.future.append(page.id)
            page.id = id
            pages[active] = page
        case .forward:
            guard let id = page.future.popLast() else { return }
            page.past.append(page.id)
            page.id = id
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
