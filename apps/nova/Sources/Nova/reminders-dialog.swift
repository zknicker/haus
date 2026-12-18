import AppKit
import HausModels
import NovaClient

extension Surface {
    /// Opens a Captain's reminders over the current page without navigating.
    func showReminders(agentID: String) {
        actions.close()
        if !commands.isHidden { commands.close() }
        guard activeDialog == nil, client.server != nil else { return }
        let name = client.sidebar.agents.first { $0.id == agentID }?.displayName
        let dialog = RemindersDialog(agentID: agentID, captain: name)
        dialog.present(in: self, focus: dialog.table)
        dialog.load(.schedule)
    }

    var openReminders: RemindersDialog? { activeDialog as? RemindersDialog }
}

/// A Captain's schedule of reminders and, on request, its execution history. Each
/// history row with an answer opens the Captain's message in its conversation.
@MainActor final class RemindersDialog: SurfaceDialog {
    enum Mode { case schedule, history }

    let agentID: String
    let table = ReminderTable()
    let detail = NSTextField(wrappingLabelWithString: "")
    private let scroll = NSScrollView()
    private(set) lazy var toggle = button("History", #selector(switchMode))
    private(set) lazy var openAnswer = button("Open Answer", #selector(openSelected))
    private(set) lazy var done = button("Done", #selector(finish))
    let rows = ReminderRows()
    private(set) var mode = Mode.schedule
    private(set) var loading = false
    private var reading: Task<Void, Never>?

    init(agentID: String, captain: String?) {
        self.agentID = agentID
        super.init(title: "Reminders")
        heading.stringValue = captain.map { $0 + " · Reminders" } ?? "Reminders"
        cardSize = CGSize(width: 560, height: 440)
        table.addTableColumn(NSTableColumn(identifier: .init("reminder")))
        table.headerView = nil
        table.style = .plain
        table.rowHeight = 40
        table.backgroundColor = .clear
        table.allowsEmptySelection = false
        table.dataSource = rows
        table.delegate = rows
        table.identifier = .init("reminders.list")
        table.setAccessibilityIdentifier("reminders.list")
        table.activate = { [weak self] in self?.activateSelected() }
        rows.selectionChanged = { [weak self] in self?.showDetail() }
        scroll.documentView = table
        scroll.hasVerticalScroller = true
        scroll.drawsBackground = false
        scroll.borderType = .lineBorder
        detail.isSelectable = true
        detail.font = .systemFont(ofSize: NSFont.systemFontSize)
        detail.identifier = .init("reminders.detail")
        card.addSubview(scroll)
        card.addSubview(detail)
        for (control, id) in [(openAnswer, "reminders.open-answer"), (toggle, "reminders.toggle")] {
            control.identifier = .init(id)
            control.setAccessibilityIdentifier(id)
        }
        openAnswer.isHidden = true
        done.setAccessibilityHelp("Close reminders and return to the page")
        arrangeLabels()
    }

    required init?(coder: NSCoder) { nil }

    override var keyLoop: [NSView] { [table, toggle, openAnswer, done] }

    override func layout() {
        super.layout()
        let width = cardSize.width
        scroll.frame = CGRect(x: 16, y: 170, width: width - 32, height: cardSize.height - 222)
        table.tableColumns.first?.width = scroll.contentSize.width
        detail.preferredMaxLayoutWidth = width - 40
        detail.frame = CGRect(x: 20, y: 56, width: width - 40, height: 104)
        status.frame = CGRect(x: 20, y: 14, width: width - 380, height: 32)
        done.frame = CGRect(x: width - 100, y: 14, width: 84, height: 32)
        openAnswer.frame = CGRect(x: width - 230, y: 14, width: 124, height: 32)
        toggle.frame = CGRect(x: width - (mode == .history ? 356 : 230), y: 14, width: 124, height: 32)
    }

    override func dismiss() {
        reading?.cancel()
        super.dismiss()
    }

    @objc func finish() { dismiss() }

    /// Switches between the schedule and the execution log. The log is read on each opening.
    @objc func switchMode() {
        load(mode == .schedule ? .history : .schedule)
        window?.makeFirstResponder(table)
    }

    func load(_ next: Mode) {
        reading?.cancel()
        mode = next
        loading = true
        rows.show(mode == .schedule ? .schedule([], nil) : .history([], nil), in: table)
        arrangeLabels()
        show(mode == .schedule ? "Loading reminders…" : "Loading history…")
        guard let client = host?.client else { return }
        let agentID = agentID
        reading = Task { [weak self] in
            do {
                let schedule = try await client.captainReminders(agentID: agentID)
                var content = ReminderRows.Content.schedule(schedule.scheduled, schedule)
                if next == .history { content = .history(try await client.reminderHistory(agentID: agentID), schedule) }
                guard let self, !Task.isCancelled, mode == next else { return }
                finishLoading(content)
            } catch is CancellationError {
                return
            } catch {
                guard let self, !Task.isCancelled, mode == next else { return }
                loading = false
                let subject = next == .schedule ? "reminders" : "reminder history"
                show("Couldn’t load \(subject). " + error.localizedDescription)
            }
        }
    }

    private func finishLoading(_ content: ReminderRows.Content) {
        loading = false
        rows.show(content, in: table)
        if !rows.isEmpty { table.selectRowIndexes([0], byExtendingSelection: false) }
        show(rows.notice)
        showDetail()
        NSAccessibility.post(element: table, notification: .rowCountChanged)
    }

    private func arrangeLabels() {
        toggle.title = mode == .schedule ? "History" : "Schedule"
        toggle.setAccessibilityLabel(mode == .schedule ? "Show reminder history" : "Show scheduled reminders")
        openAnswer.isHidden = mode == .schedule
        table.setAccessibilityLabel(mode == .schedule ? "Scheduled reminders" : "Reminder executions")
        detail.setAccessibilityLabel(mode == .schedule ? "Reminder detail" : "Execution detail")
        showDetail()
        needsLayout = true
    }

    private func showDetail() {
        let text = rows.detail(at: table.selectedRow)
        if detail.stringValue != text { detail.stringValue = text }
        openAnswer.isEnabled = rows.answer(at: table.selectedRow) != nil
    }

    /// Return on a row opens its answer in the log, and the log from the schedule.
    func activateSelected() {
        if mode == .schedule { return switchMode() }
        openSelected()
    }

    /// Opens the Captain's answer to the selected fire and puts the message in view.
    @objc func openSelected() {
        guard let answer = rows.answer(at: table.selectedRow), let surface = host else {
            return show(mode == .history && !rows.isEmpty ? "This run has no answer to open." : nil)
        }
        guard let page = surface.client.answerDestination(answer) else {
            return show("This conversation is no longer available.")
        }
        dismiss()
        if page != surface.client.destination { surface.navigate(.go(page)) }
        surface.focusComposer()
        surface.client.jumpToMessage(answer.messageID)
        NSAccessibility.post(element: surface.transcript.view, notification: .announcementRequested, userInfo: [
            .announcement: "Answer from the reminder", .priority: NSAccessibilityPriorityLevel.medium.rawValue,
        ])
    }
}

/// Return activates the selected row and Escape closes the dialog, as in a native list.
final class ReminderTable: NSTableView {
    var activate: (() -> Void)?

    override func keyDown(with event: NSEvent) {
        switch event.keyCode {
        case 36, 76: activate?()
        case 53:
            var view = superview
            while let next = view, !(next is SurfaceDialog) { view = next.superview }
            (view as? SurfaceDialog)?.dismiss()
        default: super.keyDown(with: event)
        }
    }
}
