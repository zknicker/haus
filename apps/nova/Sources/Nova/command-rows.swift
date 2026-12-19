import AppKit
import HausKit
import NovaClient

/// One destination the command menu can open.
struct CommandChoice {
    let title: String
    let destination: Destination
    let hint: String
    /// Extra text that finds the choice without showing, such as a task's short id.
    var keywords = ""

    var group: String {
        switch destination {
        case .chat: "Chats"
        case .task: "Tasks"
        case .home, .section, .newTab: "Navigation"
        }
    }

    var symbol: String {
        switch destination {
        case .section(.inbox): "tray"
        case .section(.issues): "rectangle.3.group"
        case .section(.tasks): "checklist"
        case .section(.drive): "doc.text"
        case .section(.activity): "waveform.path.ecg"
        case .home: "house"
        case .chat: "number"
        case .task: "doc.text"
        case .newTab: "globe"
        }
    }

    /// Lower ranks list first within a group. Nil means the query does not match.
    func rank(for query: String) -> Int? {
        let query = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !query.isEmpty else { return 0 }
        guard KitCommandSearch.matches(title, query: query) else {
            return KitCommandSearch.matches(keywords, query: query) ? 3 : nil
        }
        let options: String.CompareOptions = [.caseInsensitive, .diacriticInsensitive]
        if title.range(of: query, options: options.union(.anchored)) != nil { return 0 }
        return title.range(of: " " + query, options: options) != nil ? 1 : 2
    }

    private var groupOrder: Int {
        switch destination {
        case .home, .section, .newTab: 0
        case .chat: 1
        case .task: 2
        }
    }

    /// Matching choices ordered by group then rank, and the table rows with a heading per group.
    static func results(_ choices: [CommandChoice], query: String) -> (choices: [CommandChoice], rows: [Row]) {
        let ranked = choices.enumerated().compactMap { index, choice in
            choice.rank(for: query).map { (index: index, rank: $0, choice: choice) }
        }.sorted {
            ($0.choice.groupOrder, $0.rank, $0.index) < ($1.choice.groupOrder, $1.rank, $1.index)
        }.map(\.choice)
        var rows: [Row] = []
        for (index, choice) in ranked.enumerated() {
            if index == 0 || ranked[index - 1].group != choice.group { rows.append(.heading(choice.group)) }
            rows.append(.choice(index))
        }
        return (ranked, rows)
    }

    enum Row: Equatable {
        case heading(String)
        case choice(Int)
    }
}

final class CommandRow: NSTableRowView {
    override var isEmphasized: Bool {
        get { false }
        set {}
    }

    override func drawSelection(in dirtyRect: NSRect) {
        NSColor.unemphasizedSelectedContentBackgroundColor.setFill()
        KitCorners.path(bounds, radius: KitMetrics.radius).fill()
    }
}

/// Clicks run a row without taking focus from the search field. Moving the pointer highlights a row.
final class CommandTable: NSTableView {
    var hover: ((Int) -> Void)?

    override var acceptsFirstResponder: Bool { false }

    private var hoverArea: NSTrackingArea?

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let hoverArea { removeTrackingArea(hoverArea) }
        let area = NSTrackingArea(
            rect: .zero, options: [.mouseMoved, .activeInKeyWindow, .inVisibleRect], owner: self)
        addTrackingArea(area)
        hoverArea = area
    }

    override func mouseMoved(with event: NSEvent) {
        let row = row(at: convert(event.locationInWindow, from: nil))
        if row >= 0 { hover?(row) }
    }
}
