import AppKit
import HausModels

extension ChatSearchPanel: NSTableViewDataSource, NSTableViewDelegate {
    func installTable() {
        table.addTableColumn(NSTableColumn(identifier: .init("Message")))
        table.headerView = nil
        table.dataSource = self
        table.delegate = self
        table.target = self
        table.action = #selector(clickResult)
        table.hover = { [weak self] row in self?.hoverResult(row) }
        table.rowHeight = 34
        table.style = .plain
        table.intercellSpacing = .zero
        table.backgroundColor = .clear
        table.setAccessibilityLabel("Search results")
        scroll.documentView = table
        scroll.drawsBackground = false
        scroll.hasVerticalScroller = true
    }

    @objc private func clickResult() {
        if table.clickedRow >= 0 { open(table.clickedRow) }
    }

    private func hoverResult(_ row: Int) {
        guard !stale, results.indices.contains(row), row != highlighted else { return }
        table.selectRowIndexes(IndexSet(integer: row), byExtendingSelection: false)
        link()
    }

    func numberOfRows(in tableView: NSTableView) -> Int { results.count }

    func tableView(_ tableView: NSTableView, rowViewForRow row: Int) -> NSTableRowView? {
        let view = CommandRow()
        let result = results[row]
        view.setAccessibilityLabel([result.authorName, result.message.content, place(result), age(result)]
            .compactMap { $0 }.joined(separator: ", "))
        return view
    }

    func tableView(_ tableView: NSTableView, shouldSelectRow row: Int) -> Bool { !stale }

    func tableView(_ tableView: NSTableView, viewFor column: NSTableColumn?, row: Int) -> NSView? {
        let result = results[row]
        let author = NSTextField(labelWithString: result.authorName)
        author.font = .systemFont(ofSize: 13, weight: .medium)
        author.setContentCompressionResistancePriority(.defaultHigh, for: .horizontal)
        let snippet = NSTextField(labelWithAttributedString: ChatSearchSnippet.render(
            result.message.content, query: shown?.query ?? ""))
        snippet.lineBreakMode = .byTruncatingTail
        snippet.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        let facts = NSTextField(labelWithString: [result.chatArchivedAt == nil ? nil : "Archived", place(result), age(result)]
            .compactMap { $0 }.joined(separator: "  "))
        facts.font = .systemFont(ofSize: 11)
        facts.textColor = .secondaryLabelColor
        facts.setContentCompressionResistancePriority(.required, for: .horizontal)
        let stack = NSStackView(views: [author, snippet, NSView(), facts])
        stack.spacing = 8
        stack.edgeInsets = NSEdgeInsets(top: 0, left: 10, bottom: 0, right: 10)
        for view in stack.arrangedSubviews { view.setAccessibilityElement(false) }
        return stack
    }

    private func place(_ result: ChatSearchResult) -> String? {
        if let task = result.taskShortID { return "task:" + task }
        return surface?.client.chats.first { $0.id == result.message.chatID }.map(ChatSearchFilters.title)
    }

    private func age(_ result: ChatSearchResult) -> String {
        let seconds = max(0, Int(Date().timeIntervalSince(result.message.createdAt)))
        switch seconds {
        case ..<60: return "now"
        case ..<3600: return "\(seconds / 60)m"
        case ..<86_400: return "\(seconds / 3600)h"
        default: return "\(seconds / 86_400)d"
        }
    }
}

extension ChatSearchResult {
    var authorName: String {
        switch message.author {
        case .agent(_, let profile): profile?.displayName ?? "Agent"
        case .human(let profile, _): profile?.displayName ?? "Member"
        case .system: "Haus"
        }
    }
}

/// The matching window of a message with each query term marked, as the Electron Search page shows it.
enum ChatSearchSnippet {
    static let window = 220
    static let leadIn = 40

    static func render(_ content: String, query: String) -> NSAttributedString {
        let text = content.split(whereSeparator: \.isNewline).joined(separator: " ") as NSString
        let terms = query.split(whereSeparator: \.isWhitespace).map(String.init)
        let first = terms.map { text.range(of: $0, options: .caseInsensitive).location }.min() ?? NSNotFound
        let start = first == NSNotFound || first <= leadIn ? 0 : first - leadIn
        let slice = text.substring(with: NSRange(location: start, length: min(window, text.length - start))) as NSString
        let output = NSMutableAttributedString(string: (start > 0 ? "…" : "") + (slice as String)
            + (start + window < text.length ? "…" : ""), attributes: [
                .font: NSFont.systemFont(ofSize: 13), .foregroundColor: NSColor.labelColor,
            ])
        let offset = start > 0 ? 1 : 0
        for term in terms {
            var range = NSRange(location: 0, length: slice.length)
            while range.length > 0 {
                let hit = slice.range(of: term, options: .caseInsensitive, range: range)
                guard hit.location != NSNotFound else { break }
                output.addAttributes([
                    .backgroundColor: NSColor.findHighlightColor, .foregroundColor: NSColor.black,
                    .font: NSFont.systemFont(ofSize: 13, weight: .semibold),
                ], range: NSRange(location: hit.location + offset, length: hit.length))
                range = NSRange(location: NSMaxRange(hit), length: slice.length - NSMaxRange(hit))
            }
        }
        return output
    }
}
