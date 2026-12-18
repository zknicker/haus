import AppKit
import HausKit
import NovaClient

extension Surface {
    @objc func showCommands() {
        guard viewer.isHidden && !actions.modal else { return }
        closeModelPicker(animated: false)
        actions.close()
        if commands.isHidden {
            guard client.tabs.current != nil else { return }
            client.sidebar.drop(save: false)
            commands.show(in: self)
        } else {
            commands.close()
        }
    }
}

final class CommandMenu: NSView, NSSearchFieldDelegate, NSTableViewDataSource, NSTableViewDelegate {
    let search = NSSearchField()
    let table = CommandTable()
    private let scroll = NSScrollView()
    private var panel = CGRect.zero
    private var keycaps: [CGRect] = []
    let empty = NSTextField(labelWithString: "No matching commands.")
    private let footerHeight: CGFloat = 32
    private let headingHeight: CGFloat = 28
    private let footer = [
        footerLabel("Return", key: true), footerLabel("Run", key: false),
        footerLabel("Esc", key: true), footerLabel("Close", key: false),
    ]
    private var results: [CommandChoice] = []
    private var rows: [CommandChoice.Row] = []
    private weak var previous: NSResponder?

    /// The highlighted result, never a group heading.
    var highlighted: Int? {
        guard rows.indices.contains(table.selectedRow), case .choice(let index) = rows[table.selectedRow]
        else { return nil }
        return index
    }

    var headings: [String] {
        rows.compactMap { if case .heading(let title) = $0 { title } else { nil } }
    }
    private var surface: Surface? { superview as? Surface }
    override var isFlipped: Bool { true }

    init() {
        super.init(frame: .zero)
        isHidden = true
        autoresizingMask = [.width, .height]
        search.placeholderString = "Search or run a command…"
        search.controlSize = .large
        search.font = .systemFont(ofSize: 13)
        search.delegate = self
        search.setAccessibilityLabel("Command menu")
        addSubview(search)
        table.addTableColumn(NSTableColumn(identifier: .init("Command")))
        table.headerView = nil
        table.dataSource = self
        table.delegate = self
        table.target = self
        table.action = #selector(click)
        table.hover = { [weak self] row in self?.hover(row) }
        table.rowHeight = 34
        table.style = .plain
        table.intercellSpacing = .zero
        table.setAccessibilityLabel("Commands")
        table.backgroundColor = .clear
        scroll.documentView = table
        scroll.drawsBackground = false
        scroll.hasVerticalScroller = true
        addSubview(scroll)
        empty.textColor = .secondaryLabelColor
        addSubview(empty)
        for (index, label) in footer.enumerated() {
            if index.isMultiple(of: 2) { label.setAccessibilityElement(false) }
            else { label.setAccessibilityLabel(footer[index - 1].stringValue + " " + label.stringValue) }
            addSubview(label)
        }
    }

    private static func footerLabel(_ text: String, key: Bool) -> NSTextField {
        let label = NSTextField(labelWithString: text)
        label.font = .systemFont(ofSize: 12, weight: key ? .medium : .regular)
        label.textColor = .secondaryLabelColor
        return label
    }

    required init?(coder: NSCoder) { nil }

    func show(in surface: Surface) {
        previous = window?.firstResponder
        frame = surface.bounds
        isHidden = false
        search.stringValue = ""
        filter()
        window?.makeFirstResponder(search)
        link()
        surface.alignHomePickers()
        surface.viewportChanged()
    }

    func close() {
        KitCommandSearch.unlink(search.currentEditor())
        isHidden = true
        results = []
        rows = []
        table.reloadData()
        search.stringValue = ""
        surface?.alignHomePickers()
        window?.makeFirstResponder(previous)
        surface?.viewportChanged()
    }

    override func draw(_ dirtyRect: NSRect) {
        NSColor.black.withAlphaComponent(0.28).setFill()
        bounds.fill()
        let shape = KitCorners.path(panel, radius: 2 * KitMetrics.radius)
        NSColor.windowBackgroundColor.setFill()
        shape.fill()
        NSColor.separatorColor.setStroke()
        shape.stroke()
        for y in [search.frame.maxY + 7, panel.maxY - footerHeight] {
            NSColor.separatorColor.setFill()
            CGRect(x: panel.minX, y: y, width: panel.width, height: 1).fill()
        }
        NSColor.quaternaryLabelColor.setFill()
        for cap in keycaps { KitCorners.path(cap, radius: KitMetrics.radius).fill() }
    }

    override func layout() {
        super.layout()
        let width = min(564, bounds.width - 64)
        let x = (bounds.width - width) / 2
        let y = min(129, bounds.height * 0.14)
        let listHeight = rows.isEmpty ? table.rowHeight : rows.reduce(0) { $0 + height(of: $1) }
        search.frame = CGRect(x: x + 12, y: y + 7, width: width - 24, height: 32)
        scroll.frame = CGRect(
            x: x + 6, y: search.frame.maxY + 8, width: width - 12, height: min(listHeight, 10 * table.rowHeight, bounds.height - y - 100))
        panel = CGRect(x: x, y: y, width: width, height: scroll.frame.maxY - y + 6 + footerHeight)
        empty.frame = CGRect(x: x + 21, y: scroll.frame.minY + 7, width: width - 42, height: 20)
        table.sizeLastColumnToFit()
        keycaps = []
        var left = x + 12
        for (index, label) in footer.enumerated() {
            label.sizeToFit()
            let isKey = index % 2 == 0
            let size = label.frame.size
            let inset: CGFloat = isKey ? 6 : 0
            let top = panel.maxY - footerHeight / 2 - ceil(size.height / 2)
            label.setFrameOrigin(CGPoint(x: left + inset, y: top))
            if isKey {
                keycaps.append(CGRect(x: left, y: top - 2, width: size.width + 12, height: size.height + 4))
            }
            left += size.width + 2 * inset + 6
        }
        needsDisplay = true
    }

    override func mouseDown(with event: NSEvent) {
        if !panel.contains(convert(event.locationInWindow, from: nil)) { close() }
    }

    /// A click runs the clicked result. Clicking a group heading does nothing.
    @objc private func click() {
        guard rows.indices.contains(table.clickedRow), case .choice(let index) = rows[table.clickedRow]
        else { return }
        run(index)
    }

    private func run(_ index: Int) {
        let choice = results[index]
        close()
        guard let surface, surface.client.availablePages.contains(choice.destination) else { return }
        surface.navigate(.go(choice.destination))
    }

    func controlTextDidChange(_ obj: Notification) {
        if (search.currentEditor() as? NSTextView)?.hasMarkedText() != true { filter() }
    }

    private func filter() {
        guard let client = surface?.client else { return }
        var choices = Section.allCases.map {
            CommandChoice(title: $0.title, destination: .section($0), hint: "⌥⌘\($0.rawValue + 1)")
        }
        choices.append(CommandChoice(title: "New Task", destination: .home, hint: "Home"))
        choices += client.chats.map {
            CommandChoice(title: $0.sidebarTitle, destination: .chat($0.id), hint: "Chat")
        }
        choices += client.sidebar.tasks.map {
            CommandChoice(title: $0.title, destination: .task($0.id), hint: $0.shortID, keywords: $0.shortID)
        }
        (results, rows) = CommandChoice.results(choices, query: search.stringValue)
        empty.isHidden = !results.isEmpty
        table.reloadData()
        select(results.isEmpty ? nil : 0)
        needsLayout = true
        layoutSubtreeIfNeeded()
        link()
    }

    /// Highlights a result and keeps its group heading in view when it is the first of the list.
    private func select(_ index: Int?) {
        guard let index, let row = rows.firstIndex(of: .choice(index)) else { return }
        table.selectRowIndexes(IndexSet(integer: row), byExtendingSelection: false)
        table.scrollRowToVisible(index == 0 ? 0 : row)
    }

    private func move(_ step: Int) {
        select(KitCommandSearch.step(step, from: highlighted, count: results.count))
        link()
    }

    private func hover(_ row: Int) {
        guard rows.indices.contains(row), case .choice(let index) = rows[row], index != highlighted else { return }
        select(index)
        link()
    }

    private func link() {
        let row = highlighted == nil ? nil : table.rowView(atRow: table.selectedRow, makeIfNecessary: true)
        KitCommandSearch.link(search.currentEditor(), rows: results.count, selected: row)
    }

    /// The row highlighted by default is the first one, so only a moved highlight counts.
    private func escape() {
        switch KitCommandSearch.escape(query: search.stringValue, moved: (highlighted ?? 0) > 0) {
        case .clear:
            search.stringValue = ""
            filter()
        case .close: close()
        }
    }

    func control(_ control: NSControl, textView: NSTextView, doCommandBy command: Selector) -> Bool {
        guard !textView.hasMarkedText() else { return false }
        switch command {
        case #selector(NSResponder.insertNewline(_:)):
            if let index = KitCommandSearch.commit(highlighted: highlighted, count: results.count) { run(index) }
        case #selector(NSResponder.moveDown(_:)), #selector(NSResponder.insertTab(_:)): move(1)
        case #selector(NSResponder.moveUp(_:)), #selector(NSResponder.insertBacktab(_:)): move(-1)
        case #selector(NSResponder.cancelOperation(_:)): escape()
        default: return false
        }
        return true
    }

    func numberOfRows(in tableView: NSTableView) -> Int { rows.count }

    func tableView(_ tableView: NSTableView, rowViewForRow row: Int) -> NSTableRowView? {
        CommandRow()
    }

    func tableView(_ tableView: NSTableView, shouldSelectRow row: Int) -> Bool {
        if case .choice = rows[row] { true } else { false }
    }

    func tableView(_ tableView: NSTableView, heightOfRow row: Int) -> CGFloat { height(of: rows[row]) }

    private func height(of row: CommandChoice.Row) -> CGFloat {
        if case .heading = row { headingHeight } else { table.rowHeight }
    }

    func tableView(_ tableView: NSTableView, viewFor column: NSTableColumn?, row: Int) -> NSView? {
        let choice: CommandChoice
        switch rows[row] {
        case .heading(let title):
            let label = NSTextField(labelWithString: title)
            label.font = .systemFont(ofSize: 12, weight: .medium)
            label.textColor = .secondaryLabelColor
            label.setAccessibilityRole(NSAccessibility.Role(rawValue: "AXHeading"))
            let stack = NSStackView(views: [label])
            stack.edgeInsets = NSEdgeInsets(top: 8, left: 8, bottom: 0, right: 8)
            return stack
        case .choice(let index): choice = results[index]
        }
        let label = NSTextField(labelWithString: choice.title)
        label.lineBreakMode = .byTruncatingTail
        let hint = NSTextField(labelWithString: choice.hint)
        hint.font = .systemFont(ofSize: 11)
        hint.textColor = .secondaryLabelColor
        let icon = NSImageView(
            image: NSImage(systemSymbolName: choice.symbol, accessibilityDescription: nil) ?? NSImage())
        icon.contentTintColor = .secondaryLabelColor
        icon.setAccessibilityElement(false)
        let stack = NSStackView(views: [icon, label, NSView(), hint])
        stack.spacing = 8
        stack.edgeInsets = NSEdgeInsets(top: 0, left: 8, bottom: 0, right: 8)
        return stack
    }
}
