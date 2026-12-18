import AppKit
import HausKit
import HausModels
import NovaClient

extension Surface {
    var canSearchMessages: Bool {
        client.chatID != nil && client.server != nil && commands.isHidden && viewer.isHidden && !actions.modal
            && modelList == nil && activeDialog == nil
    }

    /// Command-F opens Search over the conversation, or selects the query when it is already open.
    @objc func showChatSearch() {
        if !chatSearch.isHidden { return chatSearch.focusQuery() }
        guard canSearchMessages else { return }
        actions.close()
        chatSearch.show(in: self)
    }
}

/// Server message search with Chat, author and time filters. Return opens the highlighted match in its chat.
final class ChatSearchPanel: NSView, NSSearchFieldDelegate {
    let search = NSSearchField()
    let table = CommandTable()
    let heading = NSTextField(labelWithString: "")
    let status = NSTextField(wrappingLabelWithString: "")
    let filters = ChatSearchFilters()
    let scroll = NSScrollView()
    private(set) var results: [ChatSearchResult] = []
    /// The search the visible results answer. Results for any other search are stale.
    private(set) var shown: ChatSearchRequest?
    private(set) var pending: ChatSearchRequest?
    private(set) var failed = false
    private var debounce: Task<Void, Never>?
    private var reading: Task<Void, Never>?
    private var panel = CGRect.zero
    private weak var previous: NSResponder?
    var surface: Surface? { superview as? Surface }
    var stale: Bool { pending != shown }
    var highlighted: Int? { results.indices.contains(table.selectedRow) ? table.selectedRow : nil }
    override var isFlipped: Bool { true }

    init() {
        super.init(frame: .zero)
        isHidden = true
        autoresizingMask = [.width, .height]
        setAccessibilityElement(true)
        setAccessibilityRole(.group)
        setAccessibilitySubrole(.dialog)
        setAccessibilityModal(true)
        setAccessibilityLabel("Search")
        search.placeholderString = "Search messages…"
        search.controlSize = .large
        search.font = .systemFont(ofSize: 13)
        search.delegate = self
        search.setAccessibilityLabel("Search messages")
        heading.font = .systemFont(ofSize: 12, weight: .medium)
        heading.textColor = .secondaryLabelColor
        heading.setAccessibilityRole(NSAccessibility.Role(rawValue: "AXHeading"))
        status.alignment = .center
        status.textColor = .secondaryLabelColor
        filters.changed = { [weak self] in self?.schedule(after: .zero) }
        installTable()
        for view in [search, filters, heading, scroll, status] as [NSView] { addSubview(view) }
        search.nextKeyView = filters.first
        filters.last.nextKeyView = search
    }

    required init?(coder: NSCoder) { nil }

    func show(in surface: Surface) {
        previous = window?.firstResponder
        frame = surface.bounds
        isHidden = false
        filters.reset(chats: surface.client.chats, agents: surface.client.sidebar.agents)
        search.stringValue = ""
        apply([], for: nil)
        window?.makeFirstResponder(search)
        surface.viewportChanged()
    }

    func focusQuery() {
        window?.makeFirstResponder(search)
        search.currentEditor()?.selectAll(nil)
    }

    func close(restoringFocus: Bool = true) {
        KitCommandSearch.unlink(search.currentEditor())
        debounce?.cancel()
        reading?.cancel()
        pending = nil
        apply([], for: nil)
        isHidden = true
        search.stringValue = ""
        if restoringFocus, let previous, (previous as? NSView)?.window === window {
            window?.makeFirstResponder(previous)
        } else if restoringFocus {
            surface?.focusComposer()
        }
        surface?.viewportChanged()
    }

    /// Keeps filter choices current and drops the Search when its Server or conversation is gone.
    func sync() {
        guard !isHidden, let client = surface?.client else { return }
        guard client.server != nil, client.chatID != nil else { return close() }
        if filters.update(chats: client.chats, agents: client.sidebar.agents) { schedule(after: .zero) }
    }

    func controlTextDidChange(_ obj: Notification) {
        if (search.currentEditor() as? NSTextView)?.hasMarkedText() != true { schedule(after: .milliseconds(250)) }
    }

    private func schedule(after delay: Duration) {
        debounce?.cancel()
        pending = surface?.client.searchRequest(search.stringValue, filter: filters.selection)
        guard pending != nil else {
            reading?.cancel()
            return apply([], for: nil)
        }
        markStale()
        debounce = Task { [weak self] in
            if delay > .zero { try? await Task.sleep(for: delay) }
            guard !Task.isCancelled else { return }
            self?.read()
        }
    }

    private func read() {
        reading?.cancel()
        guard let request = pending, let client = surface?.client else { return apply([], for: nil) }
        if request == shown && !failed { return markStale() }
        reading = Task { [weak self] in
            do {
                let found = try await client.searchMessages(request)
                guard let self, !Task.isCancelled, pending == request else { return }
                guard let found else { return close() }
                apply(found, for: request)
            } catch {
                guard let self, !Task.isCancelled, pending == request else { return }
                print("Message search failed", error.localizedDescription)
                failed = true
                markStale()
            }
        }
    }

    /// Shows a response and keeps the highlight on the same message when it is still a match.
    private func apply(_ found: [ChatSearchResult], for request: ChatSearchRequest?) {
        let kept = highlighted.map { results[$0].id }
        results = found
        shown = request
        failed = false
        table.reloadData()
        let row = kept.flatMap { id in found.firstIndex { $0.id == id } } ?? (found.isEmpty ? nil : 0)
        if let row {
            table.selectRowIndexes(IndexSet(integer: row), byExtendingSelection: false)
            table.scrollRowToVisible(row)
        }
        markStale()
    }

    private func markStale() {
        table.alphaValue = stale ? 0.5 : 1
        heading.stringValue = results.isEmpty ? "" : "Messages  \(results.count)"
        status.stringValue = statusText
        status.isHidden = status.stringValue.isEmpty
        scroll.isHidden = results.isEmpty
        heading.isHidden = results.isEmpty
        status.setAccessibilityLabel(status.stringValue)
        needsLayout = true
        link()
    }

    private var statusText: String {
        if failed { return "Couldn’t search messages." }
        if pending == nil { return "Search this Server\nMessages in Projects, Tasks, and DMs." }
        guard results.isEmpty, !stale, let query = shown?.query else { return "" }
        let short = query.count > 40 ? query.prefix(40) + "…" : Substring(query)
        return "No results for “\(short)”"
    }

    func link() {
        let row = highlighted.flatMap { table.rowView(atRow: $0, makeIfNecessary: true) }
        KitCommandSearch.link(search.currentEditor(), rows: stale ? 0 : results.count, selected: stale ? nil : row)
    }

    /// Opens a match only when it answers the current query and filters.
    func open(_ index: Int) {
        guard !stale, results.indices.contains(index), let surface else { return }
        let result = results[index]
        guard let page = surface.client.searchDestination(result) else {
            let message = result.chatArchivedAt == nil
                ? "This conversation is no longer available." : "This chat is archived. Open Archived projects to read its recent history."
            status.stringValue = message
            status.setAccessibilityLabel(message)
            status.isHidden = false
            needsLayout = true
            NSAccessibility.post(element: status, notification: .announcementRequested, userInfo: [
                .announcement: message, .priority: NSAccessibilityPriorityLevel.high.rawValue,
            ])
            return
        }
        close(restoringFocus: false)
        if page == surface.client.destination { surface.focusComposer() } else { surface.navigate(.go(page)) }
        surface.client.jumpToMessage(result.id)
        NSAccessibility.post(element: surface.transcript.view, notification: .announcementRequested, userInfo: [
            .announcement: "Message from \(result.authorName)", .priority: NSAccessibilityPriorityLevel.medium.rawValue,
        ])
    }

    func move(_ step: Int) {
        guard !stale, let row = KitCommandSearch.step(step, from: highlighted, count: results.count) else { return }
        table.selectRowIndexes(IndexSet(integer: row), byExtendingSelection: false)
        table.scrollRowToVisible(row)
        link()
    }

    func escape() {
        switch KitCommandSearch.escape(query: search.stringValue, moved: (highlighted ?? 0) > 0) {
        case .clear:
            search.stringValue = ""
            schedule(after: .zero)
            window?.makeFirstResponder(search)
        case .close: close()
        }
    }

    override func cancelOperation(_ sender: Any?) { escape() }

    func control(_ control: NSControl, textView: NSTextView, doCommandBy command: Selector) -> Bool {
        guard !textView.hasMarkedText() else { return false }
        switch command {
        case #selector(NSResponder.insertNewline(_:)):
            if let row = KitCommandSearch.commit(highlighted: highlighted, count: results.count) { open(row) }
        case #selector(NSResponder.moveDown(_:)): move(1)
        case #selector(NSResponder.moveUp(_:)): move(-1)
        case #selector(NSResponder.cancelOperation(_:)): escape()
        default: return false
        }
        return true
    }

    override func mouseDown(with event: NSEvent) {
        if !panel.contains(convert(event.locationInWindow, from: nil)) { close() }
    }

    override func draw(_ dirtyRect: NSRect) {
        NSColor.black.withAlphaComponent(0.28).setFill()
        bounds.fill()
        let shape = KitCorners.path(panel, radius: 2 * KitMetrics.radius)
        NSColor.windowBackgroundColor.setFill()
        shape.fill()
        NSColor.separatorColor.setStroke()
        shape.stroke()
        NSColor.separatorColor.setFill()
        CGRect(x: panel.minX, y: filters.frame.maxY + 7, width: panel.width, height: 1).fill()
    }

    override func scrollWheel(with event: NSEvent) {}

    override func layout() {
        super.layout()
        let width = min(640, bounds.width - 64)
        let x = (bounds.width - width) / 2
        let y = min(96, bounds.height * 0.12)
        search.frame = CGRect(x: x + 12, y: y + 8, width: width - 24, height: 32)
        filters.frame = CGRect(x: x + 12, y: search.frame.maxY + 8, width: width - 24, height: 24)
        let top = filters.frame.maxY + 14
        heading.frame = CGRect(x: x + 20, y: top, width: width - 40, height: heading.isHidden ? 0 : 18)
        let listTop = heading.frame.maxY + (heading.isHidden ? 0 : 4)
        let rows = CGFloat(min(results.count, 9)) * table.rowHeight
        scroll.frame = CGRect(x: x + 6, y: listTop, width: width - 12, height: min(rows, bounds.height - listTop - 48))
        let text = status.isHidden ? 0 : status.attributedStringValue.boundingRect(
            with: CGSize(width: width - 48, height: 200), options: .usesLineFragmentOrigin).height.rounded(.up)
        status.frame = CGRect(x: x + 24, y: scroll.frame.maxY + (status.isHidden ? 0 : 16), width: width - 48, height: text)
        panel = CGRect(x: x, y: y, width: width, height: status.frame.maxY + (status.isHidden ? 6 : 20) - y)
        table.sizeLastColumnToFit()
        needsDisplay = true
    }
}
