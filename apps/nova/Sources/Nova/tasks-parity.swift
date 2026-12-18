import AppKit
import HausModels
import NovaClient

extension Parity {
    private struct TasksRequest: Decodable {
        let originID, originText, taskID, shortID, title, originPlace: String
        let subtaskTitles: [String]
    }

    struct TasksReport: Encodable {
        let taskID, shortID, title, linkLabel, originPlace: String
        let subtasksInitiallyHidden: Bool
        let subtasks: [String]
        let keyLoop: [String]
        let opened: Bool
        let archived: Bool
        let archivedSubtaskStatuses: [String]
        let linkArchived: Bool
        let focusRestored: Bool
    }

    static func tasks(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(TasksRequest.self, from: data)
        let client = surface.client
        guard let window = surface.window, let all = client.selected, all.isAll else {
            throw Failure(reason: "Tasks starts in #all")
        }
        var dialog = try await openBranch(request, in: surface)
        let linkLabel = "Open task \(request.title), \(request.shortID)"
        guard let branch = surface.transcript.taskBranch(request.taskID) else {
            throw Failure(reason: "The open Task lost its branch")
        }
        guard branch.accessibilityRole() == .button,
            branch.accessibilityLabel() == linkLabel, !branch.branch.archived,
            branch.accessibilityValue() as? String == (branch.branch.unread > 0 ? "\(branch.branch.unread) unread" : "Active")
        else { throw Failure(reason: "Task AX mismatch: \(String(describing: branch.accessibilityRole())) / \(branch.accessibilityLabel() ?? "-") / \(String(describing: branch.accessibilityValue()))") }
        guard dialog.heading.stringValue == request.title, dialog.accessibilitySubrole() == .dialog,
            dialog.accessibilityLabel() == request.title, window.firstResponder === dialog.doneButton,
            !dialog.origin.isHidden, dialog.details?.originPlace == request.originPlace,
            dialog.details?.origin?.messageID == request.originID, dialog.summary.stringValue.hasPrefix(request.shortID)
        else { throw Failure(reason: "Task details lost the Task, its origin or initial focus") }
        let hidden = dialog.subtaskButtons.isEmpty && dialog.toggle.state == .off && dialog.toggle.isEnabled
        try hit(dialog.toggle, in: surface)
        let subtasks = dialog.subtaskButtons.map(\.title)
        guard dialog.toggle.state == .on, subtasks.sorted() == request.subtaskTitles.sorted(),
            dialog.subtaskButtons.allSatisfy({ dialog.card.bounds.contains($0.frame) && !$0.isHiddenOrHasHiddenAncestor })
        else { throw Failure(reason: "Expanding did not list every subtask inside the dialog") }
        let loop = try keyLoop(in: dialog)
        try snapshot(surface, dialog: dialog, to: output.appendingPathComponent("nova-details.png"))

        try await wait("Open Task becomes available") { dialog.openButton.isEnabled }
        let chatID = dialog.details?.chatID
        try hit(dialog.openButton, in: surface)
        try await wait("Follow the Task into its chat") {
            surface.activeDialog == nil && client.destination == .task(request.taskID)
                && chatID != nil && client.chatID == chatID && !client.isReading && client.messages != nil
        }
        surface.navigate(.go(.chat(all.id)))
        try await wait("Return to #all") { client.selected?.isAll == true && !client.isReading && client.messages != nil }

        dialog = try await openBranch(request, in: surface)
        try hit(dialog.archiveButton, in: surface)
        try await wait("Archive the Task") { dialog.details?.archived == true && !dialog.busy }
        guard !dialog.archiveButton.isEnabled, dialog.archiveButton.title == "Archived", !dialog.openButton.isEnabled,
            window.firstResponder === dialog.doneButton, dialog.status.stringValue == "Archived"
        else { throw Failure(reason: "Archiving left a live action or lost dialog focus") }
        try hit(dialog.toggle, in: surface)
        let statuses = dialog.subtaskButtons.compactMap(\.toolTip).map { String($0.split(separator: "·").last ?? "").trimmingCharacters(in: .whitespaces) }
        try await wait("Show the archived branch") {
            surface.transcript.taskBranch(request.taskID)?.branch.archived == true
        }
        try chatKey(dialog.doneButton, 53)
        guard surface.activeDialog == nil, let restored = window.firstResponder as? TaskBranchButton,
            restored.branch.taskID == request.taskID
        else { throw Failure(reason: "Escape did not return focus to the Task branch") }
        let linkArchived = restored.branch.archived && restored.accessibilityValue() as? String == "Archived"
        try capture(surface, to: output.appendingPathComponent("nova.png"))
        return TasksReport(
            taskID: request.taskID, shortID: request.shortID, title: request.title, linkLabel: linkLabel,
            originPlace: request.originPlace, subtasksInitiallyHidden: hidden, subtasks: subtasks.sorted(),
            keyLoop: loop, opened: true, archived: true, archivedSubtaskStatuses: statuses.sorted(),
            linkArchived: linkArchived, focusRestored: true)
    }

    /// Reveal the origin message, focus its Task branch and press it.
    private static func openBranch(_ request: TasksRequest, in surface: Surface) async throws -> TaskDetailsDialog {
        try await wait("Show the Task under its origin message") {
            surface.transcript.taskBranch(request.taskID) != nil
        }
        let row = try reveal(request.originID, content: request.originText, in: surface)
        guard let branch = surface.transcript.taskBranch(request.taskID), let window = surface.window,
            surface.transcript.view.visibleRect.contains(branch.frame), branch.frame.minY >= row.box.maxY,
            window.makeFirstResponder(branch), window.firstResponder === branch
        else { throw Failure(reason: "The Task branch is hidden or cannot take focus") }
        try hit(branch, in: surface)
        guard let dialog = surface.activeDialog as? TaskDetailsDialog, dialog.taskID == request.taskID else {
            throw Failure(reason: "The branch did not open the Task details")
        }
        try await wait("Read the Task details") { dialog.details != nil && !dialog.busy }
        return dialog
    }

    /// Follow Tab from a control until it returns, and require every stop inside the dialog.
    private static func keyLoop(in dialog: TaskDetailsDialog) throws -> [String] {
        guard let start = dialog.keyLoop.first else { throw Failure(reason: "The Task details have no controls") }
        var stops: [String] = []
        var view: NSView? = start
        repeat {
            guard let current = view, current.isDescendant(of: dialog), stops.count < 20 else {
                throw Failure(reason: "Tab left the Task details")
            }
            stops.append(current.identifier?.rawValue ?? "")
            view = current.nextKeyView
        } while view !== start
        guard stops == dialog.keyLoop.map({ $0.identifier?.rawValue ?? "" }) else {
            throw Failure(reason: "Tab order does not match the dialog controls")
        }
        return stops
    }

    private static func snapshot(_ surface: Surface, dialog: SurfaceDialog, to url: URL) throws {
        let png = try surface.renderer.snapshot(
            surface.scene, time: surface.time,
            overlays: [surface.transcript.scroll, surface.transcript.engagement, surface.editorScroll, dialog])
        try png.write(to: url)
    }
}
