import AppKit
import HausModels
import NovaClient

/// The rows a Reminders dialog lists: scheduled reminders, or one row per fire.
@MainActor final class ReminderRows: NSObject, NSTableViewDataSource, NSTableViewDelegate {
    enum Content {
        case schedule([Reminder], CaptainReminders?)
        case history([ReminderExecution], CaptainReminders?)
    }

    struct Line: Equatable {
        let id: String
        let title: String
        let summary: String
        let symbol: String
        let accessibility: String
    }

    private(set) var content = Content.schedule([], nil)
    private(set) var lines: [Line] = []
    var selectionChanged: (() -> Void)?
    var isEmpty: Bool { lines.isEmpty }

    func show(_ content: Content, in table: NSTableView) {
        self.content = content
        lines = Self.lines(content)
        table.reloadData()
    }

    /// Empty states and the log's retention, said where a person reads the list.
    var notice: String? {
        switch content {
        case .schedule(let list, _): list.isEmpty ? "No scheduled reminders. A Captain schedules them from chat." : nil
        case .history(let list, _):
            list.isEmpty ? "No executions yet. History is kept for 30 days." : "History is kept for 30 days."
        }
    }

    func answer(at row: Int) -> ReminderExecution.Answer? {
        guard case .history(let list, _) = content, list.indices.contains(row) else { return nil }
        return list[row].answer
    }

    func detail(at row: Int) -> String {
        switch content {
        case .schedule(let list, let context):
            guard list.indices.contains(row), let context else { return "" }
            let reminder = list[row]
            let schedule = context.detail(reminder)
            var parts = [
                ReminderKind(repeatRule: reminder.repeatRule).label,
                "Next run: " + schedule.nextRun,
                "Repeats: " + schedule.repeats,
                "Timezone: " + schedule.timezone,
            ]
            if let text = reminder.description?.trimmingCharacters(in: .whitespacesAndNewlines),
                !text.isEmpty, text != reminder.title { parts.append("Instructions: " + text) }
            var origin = "Created " + context.time(reminder.createdAt)
            if reminder.hasScript { origin += " · Script attached, \(reminder.scriptBytes) bytes" }
            parts.append(origin)
            return parts.joined(separator: "\n")
        case .history(let list, let context):
            guard list.indices.contains(row), let context else { return "" }
            let entry = list[row]
            var parts = [
                entry.title,
                "Executed (your time): " + context.time(entry.firedAt),
                "Scheduled for: " + context.time(entry.scheduledFor),
                "Cadence: " + entry.cadence,
            ]
            if let outcome = entry.outcome { parts.append("Outcome: " + outcome) }
            if entry.script?.timedOut == true { parts.append("The script timed out.") }
            parts.append(entry.answer == nil ? "No answer to open." : "Answered. Press Return or Open Answer to read it.")
            return parts.joined(separator: "\n")
        }
    }

    func numberOfRows(in tableView: NSTableView) -> Int { lines.count }

    func tableView(_ tableView: NSTableView, rowViewForRow row: Int) -> NSTableRowView? {
        let view = CommandRow()
        view.setAccessibilityLabel(lines[row].accessibility)
        return view
    }

    func tableView(_ tableView: NSTableView, viewFor column: NSTableColumn?, row: Int) -> NSView? {
        let line = lines[row]
        let cell = NSTableCellView()
        cell.identifier = .init("reminders.row." + line.id)
        let icon = NSImageView(image: NSImage(systemSymbolName: line.symbol, accessibilityDescription: nil) ?? NSImage())
        icon.contentTintColor = .secondaryLabelColor
        icon.frame = CGRect(x: 6, y: 11, width: 18, height: 18)
        icon.setAccessibilityElement(false)
        let title = NSTextField(labelWithString: line.title)
        title.font = .systemFont(ofSize: NSFont.systemFontSize, weight: .medium)
        title.lineBreakMode = .byTruncatingTail
        title.frame = CGRect(x: 32, y: 20, width: tableView.bounds.width - 40, height: 17)
        title.autoresizingMask = [.width]
        let summary = NSTextField(labelWithString: line.summary)
        summary.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        summary.textColor = .secondaryLabelColor
        summary.lineBreakMode = .byTruncatingTail
        summary.frame = CGRect(x: 32, y: 3, width: tableView.bounds.width - 40, height: 15)
        summary.autoresizingMask = [.width]
        for view in [icon, title, summary] as [NSView] { cell.addSubview(view) }
        cell.textField = title
        cell.setAccessibilityLabel(line.accessibility)
        cell.toolTip = line.summary
        return cell
    }

    func tableViewSelectionDidChange(_ notification: Notification) { selectionChanged?() }

    private static func lines(_ content: Content) -> [Line] {
        switch content {
        case .schedule(let list, let context):
            return list.map { reminder in
                let kind = ReminderKind(repeatRule: reminder.repeatRule)
                let summary = context?.summary(reminder) ?? ""
                return Line(id: reminder.id, title: reminder.title, summary: summary,
                    symbol: kind == .once ? "calendar" : "repeat",
                    accessibility: [reminder.title, kind.label, summary].joined(separator: ", "))
            }
        case .history(let list, let context):
            return list.map { entry in
                let time = context?.time(entry.firedAt) ?? ""
                let facts = [time, entry.cadence, entry.outcome, entry.answer == nil ? nil : "Answered"]
                    .compactMap { $0 }.filter { !$0.isEmpty }
                return Line(id: entry.fireID, title: entry.title, summary: facts.joined(separator: " · "),
                    symbol: entry.answer == nil ? "clock" : "text.bubble",
                    accessibility: ([entry.title, "executed " + time] + facts.dropFirst()).joined(separator: ", "))
            }
        }
    }
}
