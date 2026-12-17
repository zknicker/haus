import AppKit

@MainActor final class GalleryBrowserAddress {
    struct Visit: Equatable {
        let title: String
        let url: String
    }

    enum Suggestion: Equatable {
        case visit(Visit)
        case input(label: String, url: String, search: Bool)

        var id: String {
            switch self {
            case .visit(let visit): visit.url
            case .input: "input"
            }
        }

        var url: String {
            switch self {
            case .visit(let visit): visit.url
            case .input(_, let url, _): url
            }
        }

        var label: String {
            switch self {
            case .visit(let visit): visit.title
            case .input(let label, _, _): label
            }
        }

        var detail: String? {
            guard case .visit(let visit) = self else { return nil }
            return GalleryBrowserAddress.shortAddress(visit.url)
        }

        var icon: String {
            switch self {
            case .visit: "clock"
            case .input(_, _, let search): search ? "magnifyingglass" : "globe"
            }
        }
    }

    static let page = "Browser toolbar"
    static let start = "https://haus.chat"
    static let history = [
        Visit(title: "Haus shortcuts", url: "https://haus.chat/help/shortcuts"),
        Visit(title: "Haus workspace guide", url: "https://haus.chat/help/workspaces"),
        Visit(title: "Release notes", url: "https://haus.chat/releases"),
    ]

    private(set) var editing = false
    private(set) var surface: KitAnchoredMenu?
    private(set) var rows: [Suggestion] = []
    private(set) var highlighted: Int?
    private(set) var generation = -1
    private(set) var revision = 0
    private var history = GalleryBrowserAddress.history
    private var typed = false
    private var dismissed = false
    private enum Capture { case row(Int?), go }
    private var capture: Capture?

    func display(in host: GalleryView) -> String {
        synchronize(host)
        let url = current(in: host)
        if !editing { return Self.shortAddress(url) }
        return typed ? host.scene.draft : url
    }

    func begin(in host: GalleryView) {
        synchronize(host)
        guard !editing else { return }
        editing = true
        dismissed = false
        typed = false
        host.scene.edit("")
        host.field.editor.selectAll(nil)
    }

    func edit(_ value: String, in host: GalleryView) {
        typed = true
        dismissed = false
        host.scene.edit(value)
    }

    func end(in host: GalleryView) {
        guard editing else { return }
        editing = false
        typed = false
        dismissed = true
        clearRows()
        host.scene.edit("")
    }

    func escape(in host: GalleryView) {
        guard editing else { return }
        let restore = typed || rows.isEmpty
        typed = false
        dismissed = true
        clearRows()
        if restore {
            host.scene.edit("")
            host.field.editor.selectAll(nil)
        } else {
            host.updateAccessibility()
        }
    }

    func move(_ step: Int, in host: GalleryView) {
        dismissed = false
        refresh(in: host)
        guard !rows.isEmpty else { return }
        let start = highlighted ?? (step > 0 ? -1 : rows.count)
        setHighlight(min(rows.count - 1, max(0, start + step)), in: host)
    }

    func commit(in host: GalleryView) {
        if let highlighted, rows.indices.contains(highlighted) {
            commit(rows[highlighted], in: host)
        } else if let query = Self.input(host.field.editor.string) {
            commit(query, in: host)
        }
    }

    func commit(id: String, revision: Int, in host: GalleryView) -> Bool {
        guard self.revision == revision, let row = rows.first(where: { $0.id == id }) else { return false }
        commit(row, in: host)
        return true
    }

    func removeHighlighted(in host: GalleryView) -> Bool {
        guard let highlighted, rows.indices.contains(highlighted), case .visit(let visit) = rows[highlighted] else {
            return false
        }
        history.removeAll { $0.url == visit.url }
        refresh(in: host)
        host.updateAccessibility()
        return true
    }

    func refresh(in host: GalleryView) {
        synchronize(host)
        guard editing, !dismissed, !host.scene.modal, host.activeMenu == nil,
            let item = host.scene.controls.first(where: { $0.action == .edit })
        else {
            clearRows()
            return
        }
        let previous = highlighted.flatMap { rows.indices.contains($0) ? rows[$0].id : nil }
        let next = suggestions(in: host)
        guard !next.isEmpty else {
            clearRows()
            return
        }
        if rows != next || surface == nil {
            clearRows()
            rows = next
            let menu = KitAnchoredMenu(rows: next.map {
                .suggestion(label: $0.label, detail: $0.detail, icon: $0.icon)
            }, isSelection: false)
            surface = menu
            menu.showsFocus = true
            host.addSubview(menu, positioned: .above, relativeTo: nil)
        }
        highlighted = previous.flatMap { id in rows.firstIndex { $0.id == id } } ?? (typed ? 0 : nil)
        surface?.focused = highlighted
        let anchor = host.scene.controlFrame(item).bounds
        surface?.place(anchor: anchor, viewport: host.bounds, palette: Palette(host.scene),
                       width: anchor.width, trailing: false)
    }

    func pointerDown(at point: CGPoint, in host: GalleryView) -> Bool {
        guard editing else { return false }
        if let surface, surface.panel.contains(surface.convert(point, from: host)) {
            let row = surface.index(at: surface.convert(point, from: host))
            capture = .row(row)
            surface.pressed = row
            return true
        }
        if host.control(at: point)?.action == .submit {
            capture = .go
            return true
        }
        end(in: host)
        return false
    }

    func pointerUp(at point: CGPoint, in host: GalleryView) -> Bool {
        guard let capture else { return false }
        self.capture = nil
        surface?.pressed = nil
        switch capture {
        case .row(let index):
            if let surface, let index, rows.indices.contains(index),
                surface.index(at: surface.convert(point, from: host)) == index {
                commit(rows[index], in: host)
            }
        case .go:
            if host.control(at: point)?.action == .submit { commit(in: host) }
        }
        return true
    }

    private func synchronize(_ host: GalleryView) {
        guard generation != host.scene.generation else { return }
        generation = host.scene.generation
        history = Self.history
        editing = false
        typed = false
        dismissed = false
        clearRows()
    }

    private func clearRows() {
        if surface != nil { revision += 1 }
        surface?.removeFromSuperview()
        surface = nil
        rows = []
        highlighted = nil
        capture = nil
    }

    private func setHighlight(_ index: Int?, in host: GalleryView) {
        highlighted = index
        surface?.focused = index
        if let index { surface?.reveal(index) }
        host.updateAccessibility()
    }

    private func current(in host: GalleryView) -> String {
        let scene = host.scene
        return scene.state.selection == 1 && !scene.submitted.isEmpty ? scene.submitted : Self.start
    }

    private func suggestions(in host: GalleryView) -> [Suggestion] {
        if !typed {
            return history.filter { $0.url != current(in: host) }.prefix(8).map(Suggestion.visit)
        }
        let text = host.scene.draft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let input = Self.input(text) else { return [] }
        let query = text.lowercased()
        let matches = history.enumerated().compactMap { offset, visit -> (tier: Int, offset: Int, visit: Visit)? in
            guard visit.url != input.url else { return nil }
            let url = visit.url.lowercased().replacingOccurrences(of: "https://", with: "", options: .anchored)
            let title = visit.title.lowercased()
            let words = (url + " " + title).split { !$0.isLetter && !$0.isNumber }
            let tier = url.hasPrefix(query) ? 0 : words.contains { $0.hasPrefix(query) } ? 1 : 2
            guard tier < 2 || url.contains(query) || title.contains(query) else { return nil }
            return (tier, offset, visit)
        }.sorted { ($0.tier, $0.offset) < ($1.tier, $1.offset) }
        return [input] + matches.prefix(7).map { .visit($0.visit) }
    }

    private static func input(_ raw: String) -> Suggestion? {
        let text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return nil }
        let hostnamePort = text.range(of: #"^[\w.-]+:\d+(?:[/?#]|$)"#, options: .regularExpression) != nil
        let localHost = text.range(of: #"^localhost(?:[/?#]|$)"#, options: [.regularExpression, .caseInsensitive]) != nil
        if hostnamePort || localHost {
            let local = text.range(of: #"^(?:localhost|127\.0\.0\.1)\b"#, options: [.regularExpression, .caseInsensitive]) != nil
            return .input(label: "Go to " + text, url: (local ? "http://" : "https://") + text, search: false)
        }
        if text.range(of: #"^[a-z][a-z\d+.-]*:"#, options: [.regularExpression, .caseInsensitive]) != nil {
            return .input(label: "Go to " + text, url: text, search: false)
        }
        if text.rangeOfCharacter(from: .whitespacesAndNewlines) == nil && text.contains(".") {
            return .input(label: "Go to " + text, url: "https://" + text, search: false)
        }
        let allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_.!~*'()")
        let query = text.addingPercentEncoding(withAllowedCharacters: allowed) ?? text
        return .input(label: "Search Google for “" + text + "”", url: "https://www.google.com/search?q=" + query, search: true)
    }

    nonisolated static func shortAddress(_ url: String) -> String {
        guard let parts = URLComponents(string: url), let host = parts.host,
            parts.scheme == "http" || parts.scheme == "https" else { return url }
        let name = host.replacingOccurrences(of: #"^www\."#, with: "", options: [.regularExpression, .caseInsensitive])
        let port = parts.port.map { ":\($0)" } ?? ""
        return name + port + parts.path.replacingOccurrences(of: #"/+$"#, with: "", options: .regularExpression)
    }

    private func commit(_ row: Suggestion, in host: GalleryView) {
        editing = false
        typed = false
        dismissed = true
        clearRows()
        let visit = history.first(where: { $0.url == row.url }) ?? Visit(title: row.url, url: row.url)
        history.removeAll { $0.url == row.url }
        history.insert(visit, at: 0)
        host.scene.edit(row.url)
        host.scene.send(.submit, 1)
        host.focus(nil, presentsTooltip: false)
    }
}
