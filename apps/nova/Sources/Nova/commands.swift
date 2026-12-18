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

private final class CommandRow: NSTableRowView {
    override var isEmphasized: Bool {
        get { false }
        set {}
    }

    override func drawSelection(in dirtyRect: NSRect) {
        NSColor.unemphasizedSelectedContentBackgroundColor.setFill()
        KitCorners.path(bounds, radius: KitMetrics.radius).fill()
    }
}

final class CommandMenu: NSView, NSSearchFieldDelegate, NSTableViewDataSource, NSTableViewDelegate {
    struct Choice {
        let title: String
        let destination: Destination
        let hint: String

        var group: String {
            switch destination {
            case .chat: "Chats"
            case .task: "Tasks"
            case .home, .section: "Navigation"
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
            }
        }
    }

    let search = NSSearchField()
    let table = NSTableView()
    private let scroll = NSScrollView()
    private var panel = CGRect.zero
    private var keycaps: [CGRect] = []
    private let empty = NSTextField(labelWithString: "No matches")
    let heading = NSTextField(labelWithString: "")
    private let footerHeight: CGFloat = 32
    private let footer = [
        footerLabel("Return", key: true), footerLabel("Run", key: false),
        footerLabel("Esc", key: true), footerLabel("Close", key: false),
    ]
    private var results: [Choice] = []
    private weak var previous: NSResponder?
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
        table.action = #selector(run)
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
        heading.setAccessibilityRole(NSAccessibility.Role(rawValue: "AXHeading"))
        heading.font = .systemFont(ofSize: 12)
        heading.textColor = .secondaryLabelColor
        addSubview(heading)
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
        let height =
            CGFloat(max(1, min(results.count, 8))) * (table.rowHeight + table.intercellSpacing.height)
        search.frame = CGRect(x: x + 12, y: y + 7, width: width - 24, height: 32)
        heading.frame = CGRect(x: x + 18, y: search.frame.maxY + 15, width: width - 36, height: 16)
        heading.isHidden = results.isEmpty
        scroll.frame = CGRect(x: x + 6, y: heading.frame.maxY + 6, width: width - 12, height: height)
        panel = CGRect(x: x, y: y, width: width, height: scroll.frame.maxY - y + 6 + footerHeight)
        empty.frame = CGRect(x: x + 21, y: y + 65, width: width - 42, height: 20)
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

    @objc private func run() {
        let current = results.indices.contains(table.selectedRow) ? table.selectedRow : nil
        guard let row = KitCommandSearch.commit(highlighted: current, count: results.count) else { return }
        let choice = results[row]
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
            Choice(title: $0.title, destination: .section($0), hint: "⌥⌘\($0.rawValue + 1)")
        }
        choices.append(Choice(title: "New Task", destination: .home, hint: "Home"))
        choices += client.chats.map {
            Choice(title: $0.sidebarTitle, destination: .chat($0.id), hint: "Chat")
        }
        choices += client.sidebar.tasks.map {
            Choice(title: $0.title, destination: .task($0.id), hint: $0.shortID)
        }
        results = choices.filter { KitCommandSearch.matches($0.title, query: search.stringValue) }
        empty.isHidden = !results.isEmpty
        let group = results.first?.group
        heading.stringValue = results.allSatisfy { $0.group == group } ? group ?? "" : "Results"
        table.reloadData()
        select(0)
        needsLayout = true
        layoutSubtreeIfNeeded()
        link()
    }

    private func select(_ index: Int?) {
        guard let index, results.indices.contains(index) else { return }
        table.selectRowIndexes(IndexSet(integer: index), byExtendingSelection: false)
        table.scrollRowToVisible(index)
    }

    private func move(_ step: Int) {
        let current = results.indices.contains(table.selectedRow) ? table.selectedRow : nil
        select(KitCommandSearch.step(step, from: current, count: results.count))
        link()
    }

    private func link() {
        let row = results.indices.contains(table.selectedRow)
            ? table.rowView(atRow: table.selectedRow, makeIfNecessary: true) : nil
        KitCommandSearch.link(search.currentEditor(), rows: results.count, selected: row)
    }

    /// The row highlighted by default is the first one, so only a moved highlight counts.
    private func escape() {
        switch KitCommandSearch.escape(query: search.stringValue, moved: table.selectedRow > 0) {
        case .clear:
            search.stringValue = ""
            filter()
        case .close: close()
        }
    }

    func control(_ control: NSControl, textView: NSTextView, doCommandBy command: Selector) -> Bool {
        guard !textView.hasMarkedText() else { return false }
        switch command {
        case #selector(NSResponder.insertNewline(_:)): run()
        case #selector(NSResponder.moveDown(_:)), #selector(NSResponder.insertTab(_:)): move(1)
        case #selector(NSResponder.moveUp(_:)), #selector(NSResponder.insertBacktab(_:)): move(-1)
        case #selector(NSResponder.cancelOperation(_:)): escape()
        default: return false
        }
        return true
    }

    func numberOfRows(in tableView: NSTableView) -> Int { results.count }

    func tableView(_ tableView: NSTableView, rowViewForRow row: Int) -> NSTableRowView? {
        CommandRow()
    }

    func tableView(_ tableView: NSTableView, viewFor column: NSTableColumn?, row: Int) -> NSView? {
        let choice = results[row]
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
