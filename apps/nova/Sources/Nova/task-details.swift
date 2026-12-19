import AppKit
import HausModels
import NovaClient

/// A Task's details over the page: where it started, its subtasks, and Open or Archive.
/// The origin message's branch and Find tasks both open it by the Server's Task id.
@MainActor final class TaskDetailsDialog: SurfaceDialog {
    private(set) var taskID: String
    private(set) var details: TaskDetails?
    private(set) var busy = false
    let summary = NSTextField(labelWithString: "")
    let origin = NSButton(title: "", target: nil, action: nil)
    let toggle = NSButton(title: "", target: nil, action: nil)
    let toggleLabel = NSTextField(labelWithString: "Subtasks")
    private(set) var subtaskButtons: [NSButton] = []
    private(set) var openButton: NSButton!
    private(set) var archiveButton: NSButton!
    private(set) var startButton: NSButton!
    private(set) var doneButton: NSButton!
    private var read: Task<Void, Never>?
    private var openerKey: NSUserInterfaceItemIdentifier?
    private var expanded: Bool { toggle.state == .on }

    init(taskID: String) {
        self.taskID = taskID
        super.init(title: "Task")
        cardSize = CGSize(width: 420, height: 196)
        summary.textColor = .secondaryLabelColor
        summary.lineBreakMode = .byTruncatingTail
        origin.bezelStyle = .inline
        origin.target = self
        origin.action = #selector(showOrigin)
        origin.identifier = .init("dialog.task-origin")
        origin.isHidden = true
        toggle.bezelStyle = .disclosure
        toggle.setButtonType(.pushOnPushOff)
        toggle.target = self
        toggle.action = #selector(toggleSubtasks)
        toggle.identifier = .init("dialog.subtasks")
        toggle.setAccessibilityLabel("Subtasks")
        toggleLabel.textColor = .labelColor
        for view in [summary, origin, toggle, toggleLabel] as [NSView] { card.addSubview(view) }
        openButton = button("Open Task", #selector(openTask))
        archiveButton = button("Archive", #selector(archiveTask))
        startButton = button("Start Agent", #selector(startAgent))
        startButton.setAccessibilityHelp("Restore delivery of new messages to this Task Agent")
        doneButton = button("Done", #selector(close), key: "\r")
        apply()
    }

    required init?(coder: NSCoder) { fatalError("No storyboard") }

    override var keyLoop: [NSView] {
        let head: [NSButton] = origin.isHidden ? [toggle] : [origin, toggle]
        let controls: [NSButton] = head + [startButton] + subtaskButtons + [openButton, archiveButton, doneButton]
        return controls.filter(\.isEnabled)
    }

    func present(in surface: Surface) {
        openerKey = (surface.window?.firstResponder as? NSView)?.identifier
        present(in: surface, focus: doneButton)
        load(taskID)
    }

    /// Show another Task in place, as a subtask row or a second open request does.
    func load(_ id: String) {
        guard let client = host?.client else { return }
        read?.cancel()
        if id != taskID { (taskID, details) = (id, nil) }
        toggle.state = .off
        busy = true
        status.stringValue = "Loading…"
        status.isHidden = false
        apply()
        read = Task { [weak self] in
            do {
                let details = try await client.taskDetails(id)
                guard let self, !Task.isCancelled, taskID == id else { return }
                finish(details, message: nil)
            } catch {
                guard let self, !Task.isCancelled else { return }
                finish(nil, message: "Couldn’t read this Task. " + error.localizedDescription)
            }
        }
    }

    override func dismiss() {
        read?.cancel()
        let surface = host
        let key = openerKey
        super.dismiss()
        // Archiving rebuilds the transcript, so the branch that opened the dialog may be a new button.
        if let key, let surface, (surface.window?.firstResponder as? NSView)?.identifier != key,
            let branch = surface.transcript.control(key), !branch.isHiddenOrHasHiddenAncestor {
            surface.window?.makeFirstResponder(branch)
        }
    }

    private func finish(_ details: TaskDetails?, message: String?) {
        busy = false
        if let details { self.details = details }
        show(message)
        apply()
        if let focus = window?.firstResponder as? NSControl, !focus.isEnabled { window?.makeFirstResponder(doneButton) }
    }

    func syncOpenButton() {
        openButton.isEnabled = !busy && details.map { !$0.archived && host?.client.canOpenTask($0.id) == true } == true
    }

    private func apply() {
        heading.stringValue = details?.title ?? "Task"
        setAccessibilityLabel(heading.stringValue)
        summary.stringValue = details.map { [$0.shortID, $0.status] + ($0.parentTitle.map { ["Subtask of " + $0] } ?? []) }?
            .joined(separator: "  ·  ") ?? ""
        origin.title = details?.originPlace.map { "Started from a message in " + $0 } ?? ""
        origin.isHidden = details?.origin == nil || details?.originPlace == nil
        let count = details?.subtasks.count ?? 0
        toggleLabel.stringValue = count == 0 ? "No subtasks" : count == 1 ? "1 subtask" : "\(count) subtasks"
        toggle.isEnabled = !busy && count > 0
        toggle.setAccessibilityLabel(toggleLabel.stringValue)
        syncOpenButton()
        startButton.isEnabled = !busy && details?.stoppedAgentID != nil && host?.client.canStopAgents == true
        startButton.isHidden = !startButton.isEnabled
        archiveButton.isEnabled = !busy && details?.archived == false
        archiveButton.title = details?.archived == true ? "Archived" : "Archive"
        rebuildSubtasks()
    }

    private func rebuildSubtasks() {
        for button in subtaskButtons { button.removeFromSuperview() }
        subtaskButtons = expanded ? (details?.subtasks ?? []).map { subtask in
            let button = NSButton(title: subtask.title, target: self, action: #selector(showSubtask(_:)))
            button.bezelStyle = .inline
            button.lineBreakMode = .byTruncatingTail
            button.alignment = .left
            button.identifier = .init("dialog.subtask/" + subtask.id)
            button.setAccessibilityLabel("\(subtask.title), \(subtask.shortID), \(subtask.status)")
            button.toolTip = subtask.shortID + "  ·  " + subtask.status
            card.addSubview(button)
            return button
        } : []
        toggle.setAccessibilityExpanded(expanded)
        cardSize.height = 196 + CGFloat(subtaskButtons.count) * 28
        needsLayout = true
        layoutSubtreeIfNeeded()
        relink()
        NSAccessibility.post(element: card, notification: .layoutChanged)
    }

    private func relink() {
        let loop = keyLoop
        guard !loop.isEmpty else { return }
        for (index, view) in loop.enumerated() { view.nextKeyView = loop[(index + 1) % loop.count] }
    }

    override func layout() {
        super.layout()
        let width = cardSize.width - 40
        func top(_ y: CGFloat, _ height: CGFloat) -> CGFloat { cardSize.height - y - height }
        summary.frame = CGRect(x: 20, y: top(44, 18), width: width, height: 18)
        origin.frame = CGRect(x: 18, y: top(68, 20), width: min(width, origin.intrinsicContentSize.width + 8), height: 20)
        toggle.frame = CGRect(x: 18, y: top(98, 20), width: 20, height: 20)
        toggleLabel.frame = CGRect(x: 40, y: top(99, 18), width: width - 136, height: 18)
        startButton.frame = CGRect(x: cardSize.width - 132, y: top(94, 28), width: 112, height: 28)
        for (index, button) in subtaskButtons.enumerated() {
            button.frame = CGRect(x: 40, y: top(124 + CGFloat(index) * 28, 22), width: width - 20, height: 22)
        }
        status.frame = CGRect(x: 20, y: 52, width: width, height: 16)
        var x = cardSize.width - 20
        for button in [doneButton, archiveButton, openButton] as [NSButton] {
            let w = max(84, button.intrinsicContentSize.width)
            x -= w
            button.frame = CGRect(x: x, y: 14, width: w, height: 28)
            x -= 8
        }
    }

    @objc private func startAgent() {
        guard !busy, let agent = details?.stoppedAgentID, let client = host?.client else { return }
        busy = true
        window?.makeFirstResponder(doneButton)
        show("Starting Agent…")
        apply()
        read = Task { [weak self] in
            guard !Task.isCancelled else { return }
            do {
                let started = try await client.startAgent(agent)
                guard let self, !Task.isCancelled else { return }
                if started { load(taskID) } else { finish(nil, message: "Agent is still stopped.") }
            } catch {
                guard !Task.isCancelled else { return }
                self?.finish(nil, message: "Couldn’t start Agent. " + error.localizedDescription)
            }
        }
    }

    @objc private func toggleSubtasks() {
        let focused = window?.firstResponder === toggle
        rebuildSubtasks()
        if focused { window?.makeFirstResponder(toggle) }
    }

    @objc private func showSubtask(_ sender: NSButton) {
        guard let id = details?.subtasks.first(where: { "dialog.subtask/" + $0.id == sender.identifier?.rawValue })?.id
        else { return }
        load(id)
        window?.makeFirstResponder(doneButton)
    }

    @objc private func showOrigin() {
        guard let origin = details?.origin, let surface = host else { return }
        dismiss()
        surface.navigate(.go(.chat(origin.chatID)))
        surface.client.jumpToMessage(origin.messageID)
    }

    @objc private func openTask() {
        guard let details, let surface = host else { return }
        dismiss()
        surface.navigate(.go(.task(details.id)))
    }

    @objc private func archiveTask() {
        guard let details, !details.archived, let client = host?.client else { return }
        busy = true
        show("Archiving…")
        apply()
        read?.cancel()
        read = Task { [weak self] in
            do {
                try await client.archiveTask(details)
                guard !Task.isCancelled else { return }
                do {
                    let archived = try await client.taskDetails(details.id)
                    guard !Task.isCancelled else { return }
                    self?.finish(archived, message: "Archived")
                } catch {
                    guard let self, !Task.isCancelled else { return }
                    self.details = nil
                    finish(nil, message: "Archived. Couldn’t reload Task details.")
                }
            } catch {
                guard let self, !Task.isCancelled else { return }
                finish(nil, message: "Couldn’t archive this Task. " + error.localizedDescription)
            }
        }
    }

    @objc private func close() { dismiss() }
}

extension Surface {
    /// Opens a Task's details by its Server id, from its origin message or from Find tasks.
    func openTaskDetails(id: String) {
        if let dialog = activeDialog as? TaskDetailsDialog { return dialog.load(id) }
        guard activeDialog == nil else { return }
        TaskDetailsDialog(taskID: id).present(in: self)
    }
}
