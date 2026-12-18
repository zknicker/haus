import AppKit
import HausModels
import NovaClient

/// Archived Projects stay out of the sidebar and tabs. This panel lists them, shows the
/// chosen Project's history read-only and restores it to the sidebar.
@MainActor final class ProjectArchive: SurfaceDialog, NSTableViewDataSource, NSTableViewDelegate {
    let list = NSTableView()
    let history = NSTextView()
    private let listScroll = NSScrollView()
    private let historyScroll = NSScrollView()
    private(set) lazy var restore = button("Restore", #selector(restoreSelected))
    private(set) lazy var done = button("Done", #selector(finish), key: "\u{1b}")
    private let projects: Projects
    private var restoreNotice: String?
    private let restoreProject: @MainActor (ChatSummary) async throws -> Void
    private(set) var rows: [ChatSummary] = []

    init(_ projects: Projects, canRestore: Bool, onRestore: @escaping @MainActor (ChatSummary) async throws -> Void) {
        self.projects = projects
        restoreProject = onRestore
        super.init(title: "Archived projects")
        cardSize = CGSize(width: 600, height: 400)
        let column = NSTableColumn(identifier: .init("project"))
        list.addTableColumn(column)
        list.headerView = nil
        list.rowSizeStyle = .medium
        list.style = .plain
        list.backgroundColor = .clear
        list.allowsEmptySelection = false
        list.dataSource = self
        list.delegate = self
        list.setAccessibilityLabel("Archived projects")
        list.identifier = .init("project.archived")
        listScroll.documentView = list
        listScroll.hasVerticalScroller = true
        listScroll.drawsBackground = false
        history.autoresizingMask = [.width]
        history.isEditable = false
        history.isSelectable = true
        history.drawsBackground = false
        history.textContainerInset = CGSize(width: 8, height: 8)
        history.font = .systemFont(ofSize: NSFont.systemFontSize)
        history.identifier = .init("project.history")
        historyScroll.documentView = history
        historyScroll.hasVerticalScroller = true
        historyScroll.borderType = .lineBorder
        historyScroll.drawsBackground = false
        card.addSubview(listScroll)
        card.addSubview(historyScroll)
        restore.isHidden = !canRestore
        projects.onUpdate = { [weak self] in self?.reload() }
        projects.loadArchived()
        reload()
    }

    required init?(coder: NSCoder) { fatalError("No storyboard") }

    override var keyLoop: [NSView] { [list, history, restore, done] }

    var selected: ChatSummary? { rows.indices.contains(list.selectedRow) ? rows[list.selectedRow] : nil }

    override func layout() {
        super.layout()
        let top = cardSize.height - 52
        listScroll.frame = CGRect(x: 12, y: 60, width: 200, height: top - 60)
        historyScroll.frame = CGRect(x: 224, y: 60, width: cardSize.width - 244, height: top - 60)
        history.minSize = historyScroll.contentSize
        history.maxSize = CGSize(width: historyScroll.contentSize.width, height: .greatestFiniteMagnitude)
        history.isVerticallyResizable = true
        history.textContainer?.widthTracksTextView = true
        history.frame.size.width = historyScroll.contentSize.width
        list.tableColumns.first?.width = listScroll.contentSize.width
        status.frame = CGRect(x: 20, y: 14, width: cardSize.width - 248, height: 32)
        done.frame = CGRect(x: cardSize.width - 108, y: 14, width: 92, height: 32)
        restore.frame = CGRect(x: cardSize.width - 204, y: 14, width: 92, height: 32)
    }

    override func dismiss() {
        projects.onUpdate = nil
        super.dismiss()
    }

    @objc func finish() { dismiss() }

    func reload() {
        let previous = selected?.id
        rows = projects.archived ?? []
        list.reloadData()
        if let index = rows.firstIndex(where: { $0.id == previous }) ?? (rows.isEmpty ? nil : 0) {
            list.selectRowIndexes([index], byExtendingSelection: false)
        }
        showHistory()
    }

    private func showHistory() {
        let chat = selected
        restore.isEnabled = chat.map { !projects.pending.contains($0.id) } ?? false
        history.setAccessibilityLabel(chat.map { "History of " + $0.sidebarTitle + ", read only" } ?? "History")
        if projects.archived == nil {
            show(projects.listFailed ? "Couldn’t load archived projects." : "Loading archived projects…")
        } else if rows.isEmpty {
            show(restoreNotice ?? "No archived projects. Archived projects stay readable and can be restored here.")
        } else {
            show(restoreNotice)
        }
        guard let chat else { return showText("") }
        projects.readHistory(chat.id)
        switch projects.histories[chat.id] {
        case .read(let messages):
            showText(messages.isEmpty ? "No messages." : messages.map(\.content).joined(separator: "\n\n"))
        case .failed: showText("Couldn’t load this project’s history.")
        case .reading, nil: showText("Loading history…")
        }
    }

    private func showText(_ text: String) {
        if history.string != text { history.string = text }
    }

    @objc func restoreSelected() {
        guard let chat = selected, restore.isEnabled, !restore.isHidden else { return }
        restoreNotice = nil
        restore.isEnabled = false
        Task {
            do {
                try await restoreProject(chat)
                restoreNotice = "Restored " + chat.sidebarTitle + " to the sidebar."
                show(restoreNotice)
                window?.makeFirstResponder(list)
            } catch {
                showHistory()
                show(error.localizedDescription)
            }
        }
    }

    func numberOfRows(in tableView: NSTableView) -> Int { rows.count }

    func tableView(_ tableView: NSTableView, rowViewForRow row: Int) -> NSTableRowView? {
        let view = CommandRow()
        view.setAccessibilityLabel(rows[row].sidebarTitle)
        return view
    }

    func tableView(_ tableView: NSTableView, viewFor column: NSTableColumn?, row: Int) -> NSView? {
        let chat = rows[row]
        let cell = NSTableCellView()
        let title = NSTextField(labelWithString: chat.sidebarTitle)
        title.textColor = .labelColor
        title.lineBreakMode = .byTruncatingTail
        title.frame = CGRect(x: 6, y: 4, width: tableView.bounds.width - 12, height: 18)
        title.autoresizingMask = [.width]
        cell.addSubview(title)
        cell.textField = title
        let archived = chat.archivedAt.map { $0.formatted(date: .abbreviated, time: .omitted) } ?? "recently"
        cell.setAccessibilityLabel(chat.sidebarTitle + ", archived " + archived)
        cell.toolTip = "Archived " + archived
        return cell
    }

    func tableViewSelectionDidChange(_ notification: Notification) { showHistory() }
}

extension Surface {
    @objc func showArchivedProjects() {
        guard activeDialog == nil, client.server != nil else { return }
        let panel = ProjectArchive(client.projects, canRestore: client.canManageProjects) { [weak self] chat in
            guard let self else { return }
            try await client.restoreProject(chat)
        }
        panel.present(in: self, focus: panel.list)
    }

    func archiveProject(_ chat: ChatSummary) {
        Task {
            do {
                try await client.projects.archive(chat)
                focusSidebar()
                guard let window else { return }
                NSAccessibility.post(element: window, notification: .announcementRequested, userInfo: [
                    .announcement: "Archived \(chat.sidebarTitle). Archived projects keeps its history.",
                    .priority: NSAccessibilityPriorityLevel.medium.rawValue,
                ])
            } catch {
                guard let window, !(error is CancellationError) else { return }
                _ = await NSAlert(error: error).beginSheetModal(for: window)
            }
        }
    }
}
