import AppKit
import NovaClient

/// The Issue board over the Work list: one column per status, with the chosen Issue's
/// status, assignee and Task links below. Every change is a Server write; a card moves
/// when the Server answers and keeps keyboard focus as it changes columns.
@MainActor final class IssueBoard: SurfaceDialog {
    let desk: IssueDesk
    private(set) var selected: String
    private(set) var cards: [String: IssueCardButton] = [:]
    private(set) var columns: [IssueColumn] = []
    let content = IssueBoardContent()
    let statusMenu = IssueMenu(frame: .zero, pullsDown: false)
    let assigneeMenu = IssueMenu(frame: .zero, pullsDown: false)
    let taskMenu = IssueMenu(frame: .zero, pullsDown: false)
    let linkButton = IssueBoardButton(title: "Link Task", target: nil, action: nil)
    let doneButton = IssueBoardButton(title: "Done", target: nil, action: nil)
    let linked = NSTextField(labelWithString: "")
    private var assignees: [IssueAssignee?] = []
    private var linkable: [IssueTaskOption] = []
    private var shownError: String?
    /// The card to scroll into view at the next layout: the chosen card on open, then any focused card that changes columns.
    private var reveal: String?
    var presented = false

    init(desk: IssueDesk, selected: String) {
        self.desk = desk
        self.selected = selected
        reveal = selected
        super.init(title: "Issues")
        card.addSubview(content)
        content.addSubview(status)
        linked.textColor = .secondaryLabelColor
        linked.lineBreakMode = .byTruncatingTail
        for (menu, label, action) in [
            (statusMenu, "Status", #selector(changeStatus)), (assigneeMenu, "Assignee", #selector(changeAssignee)),
            (taskMenu, "Task to link", nil),
        ] as [(IssueMenu, String, Selector?)] {
            menu.target = self
            menu.action = action
            menu.setAccessibilityLabel(label)
            menu.identifier = .init("issue." + label.lowercased().replacingOccurrences(of: " ", with: "-"))
        }
        for (button, action, key) in [(linkButton, #selector(linkTask), ""), (doneButton, #selector(finish), "\r")] {
            button.target = self
            button.action = action
            button.bezelStyle = .push
            button.keyEquivalent = key
            button.identifier = .init("dialog." + button.title.lowercased())
            button.setAccessibilityIdentifier(button.identifier?.rawValue)
        }
        for view in [statusMenu, assigneeMenu, taskMenu, linkButton, doneButton, linked] as [NSView] {
            content.addSubview(view)
        }
        render()
    }

    required init?(coder: NSCoder) { fatalError("No storyboard") }

    override var keyLoop: [NSView] {
        columns.flatMap(\.stack.subviews) + [statusMenu, assigneeMenu, taskMenu, linkButton, doneButton]
    }

    /// The control that takes focus when the board opens: the chosen Issue's card.
    var focusTarget: NSView { cards[selected] ?? doneButton }

    func render() {
        let all = desk.cards ?? []
        let statuses = IssueStatus.allCases.filter { $0 != .canceled || all.contains { $0.status == .canceled } }
        if columns.map(\.status) != statuses {
            columns.forEach { $0.remove() }
            columns = statuses.map { IssueColumn($0, in: content) }
        }
        let focused = window?.firstResponder as? IssueCardButton
        let focusedColumn = focused?.superview
        var unused = cards
        for column in columns {
            let members = all.filter { $0.status == column.status }
            column.show(count: members.count)
            let buttons = members.map { issue in
                let button = unused.removeValue(forKey: issue.id) ?? IssueCardButton(issueID: issue.id, board: self)
                cards[issue.id] = button
                button.show(issue, assignee: desk.name(of: issue.assignee), selected: issue.id == selected)
                return button
            }
            if column.stack.subviews != buttons {
                for button in buttons {
                    button.removeFromSuperview()
                    column.stack.addSubview(button)
                }
            }
        }
        for (id, button) in unused {
            button.removeFromSuperview()
            cards[id] = nil
        }
        if let focused, focused.superview != nil {
            if focused.superview !== focusedColumn { reveal = focused.issueID }
            if window?.firstResponder !== focused { window?.makeFirstResponder(focused) }
        }
        relinkKeys()
        renderInspector()
        needsLayout = true
    }

    private func renderInspector() {
        let issue = desk.card(selected)
        let idle = desk.writing == nil
        for control in [statusMenu, assigneeMenu, taskMenu, linkButton] as [NSControl] {
            control.isEnabled = issue != nil && idle
        }
        let message = desk.error ?? (idle ? nil : "Saving…")
        if message != shownError {
            shownError = message
            show(message)
        }
        guard let issue else {
            linked.stringValue = desk.cards == nil ? "Loading Issues…" : "This Issue is no longer on the board."
            return
        }
        fill(statusMenu, IssueStatus.allCases.map(\.title))
        statusMenu.selectItem(at: IssueStatus.allCases.firstIndex(of: issue.status) ?? 0)
        let known = desk.people.map(\.assignee)
        let current = issue.assignee.flatMap { known.contains($0) ? nil : $0 }
        assignees = [nil] + known + (current.map { [$0] } ?? [])
        fill(assigneeMenu, assignees.map(desk.name(of:)))
        assigneeMenu.selectItem(at: assignees.firstIndex(of: issue.assignee) ?? 0)
        linkable = desk.tasks.filter { !issue.taskIDs.contains($0.id) }
        fill(taskMenu, linkable.isEmpty ? ["No Tasks to link"] : linkable.map(\.title))
        taskMenu.isEnabled = idle && !linkable.isEmpty
        linkButton.isEnabled = idle && !linkable.isEmpty
        let titles = issue.taskIDs.map { id in desk.tasks.first { $0.id == id }?.title ?? "A Task you can’t see" }
        linked.stringValue = titles.isEmpty ? issue.code + " has no linked Tasks" : "Linked Tasks: " + titles.joined(separator: ", ")
    }

    override func layout() {
        cardSize = CGSize(width: min(bounds.width - 48, 920), height: min(bounds.height - 48, 520))
        super.layout()
        content.frame = CGRect(x: 0, y: 0, width: cardSize.width, height: cardSize.height - 48)
        let width = content.bounds.width, height = content.bounds.height, gap: CGFloat = 10
        let count = CGFloat(max(columns.count, 1))
        let column = ((width - 40 - gap * (count - 1)) / count).rounded(.down)
        for (index, item) in columns.enumerated() {
            item.place(CGRect(x: 20 + CGFloat(index) * (column + gap), y: 0, width: column, height: height - 112))
        }
        let row = height - 96
        statusMenu.frame = CGRect(x: 20, y: row, width: 140, height: 28)
        assigneeMenu.frame = CGRect(x: 168, y: row, width: 170, height: 28)
        linkButton.frame = CGRect(x: width - 120, y: row, width: 100, height: 28)
        taskMenu.frame = CGRect(x: 346, y: row, width: linkButton.frame.minX - 354, height: 28)
        linked.frame = CGRect(x: 20, y: height - 58, width: width - 150, height: 18)
        status.frame = CGRect(x: 20, y: height - 36, width: width - 150, height: 18)
        doneButton.frame = CGRect(x: width - 110, y: height - 52, width: 90, height: 32)
        if let id = reveal, let shown = cards[id], shown.superview != nil, window != nil, width > 0 {
            reveal = nil
            shown.scrollToVisible(shown.bounds)
        }
    }

    @objc func chooseCard(_ sender: IssueCardButton) {
        selected = sender.issueID
        render()
    }

    @objc private func changeStatus() {
        let index = statusMenu.indexOfSelectedItem
        guard IssueStatus.allCases.indices.contains(index) else { return }
        refuseUnless(desk.move(selected, to: IssueStatus.allCases[index]))
    }

    @objc private func changeAssignee() {
        let index = assigneeMenu.indexOfSelectedItem
        guard assignees.indices.contains(index) else { return }
        refuseUnless(desk.assign(selected, to: assignees[index]))
    }

    @objc private func linkTask() {
        let index = taskMenu.indexOfSelectedItem
        guard linkable.indices.contains(index) else { return }
        refuseUnless(desk.link(selected, task: linkable[index].id))
    }

    /// A change that can't start beeps and puts the menus back on the saved Issue.
    private func refuseUnless(_ started: Bool) {
        guard !started else { return }
        NSSound.beep()
        renderInspector()
    }

    @objc private func finish() { dismiss() }

    /// The desk's change handler holds the board until it closes.
    override func dismiss() {
        desk.changed = {}
        let surface = host
        super.dismiss()
        surface?.focusEntry(selected)
    }

    /// Moves a card one column left or right from the keyboard.
    func shift(_ id: String, by step: Int) {
        if selected != id {
            selected = id
            render()
        }
        guard let issue = desk.card(id), let index = columns.firstIndex(where: { $0.status == issue.status }),
            columns.indices.contains(index + step)
        else { return NSSound.beep() }
        refuseUnless(desk.move(id, to: columns[index + step].status))
    }

    private func fill(_ menu: NSPopUpButton, _ titles: [String]) {
        guard menu.itemTitles != titles else { return }
        menu.removeAllItems()
        for title in titles { menu.menu?.addItem(NSMenuItem(title: title, action: nil, keyEquivalent: "")) }
    }

    /// Cards come and go as Issues move, so the Tab loop is rebuilt after each render.
    private func relinkKeys() {
        let loop = keyLoop.filter { !$0.isHidden }
        for (index, view) in loop.enumerated() { view.nextKeyView = loop[(index + 1) % loop.count] }
    }
}

extension Surface {
    /// Opens the Issue board with the given Issue chosen once its first read returns.
    func openIssue(id: String) {
        guard activeDialog == nil else { return }
        let desk = client.issueDesk()
        let board = IssueBoard(desk: desk, selected: id)
        desk.changed = { [weak self] in
            guard let self else { return }
            board.render()
            guard !board.presented else { return }
            board.presented = true
            board.present(in: self, focus: board.focusTarget)
        }
        desk.load()
    }
}
