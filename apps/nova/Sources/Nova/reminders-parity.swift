import AppKit
import HausModels
import NovaClient

extension Parity {
    private struct RemindersRequest: Decodable {
        let agentID, reminderID, reminderTitle, fireID: String
        let answerChatID, answerMessageID, answerContent: String
    }

    struct RemindersReport: Encodable {
        let agentId, reminderId, reminderTitle, scheduleSummary, fireId: String
        let answerChatId, answerMessageId, renderedAnswer: String
        let scheduledIds, historyFireIds: [String]
        let detail, executionDetail, dialogLabel, listLabel, historyLabel, retention: String
        let keyboard, escapeCloses, tabLoop, answerFocused: Bool
    }

    static func reminders(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(RemindersRequest.self, from: data)
        let client = surface.client
        guard let window = surface.window, client.connection == .live, client.selected?.isAll == true else {
            throw Failure(reason: "Reminders must start live from #all")
        }
        var dialog = try await openReminders(request, in: surface)
        guard dialog.isAccessibilityElement(), dialog.accessibilityLabel() == "Reminders",
            dialog.accessibilitySubrole() == .dialog, dialog.isAccessibilityModal(),
            window.firstResponder === dialog.table, dialog.table.accessibilityLabel() == "Scheduled reminders"
        else { throw Failure(reason: "Reminders is not a labeled modal dialog with its list focused") }
        let scheduledIds = dialog.rows.lines.map(\.id)
        let listLabel = dialog.table.accessibilityLabel() ?? ""
        try select(request.reminderID, in: dialog)
        let detail = dialog.detail.stringValue
        guard let line = dialog.rows.lines.first(where: { $0.id == request.reminderID }),
            line.title == request.reminderTitle, line.accessibility.contains("Recurring reminder"),
            detail.hasPrefix("Recurring reminder"), detail.contains("Repeats: "), dialog.openAnswer.isHidden
        else { throw Failure(reason: "The scheduled reminder lacks its kind, schedule or detail") }

        let tabLoop = try verifyTabLoop(dialog)
        try chatKey(dialog.table, 53)
        let focus = window.firstResponder as? NSView
        let escapeCloses = surface.openReminders == nil && focus?.window === window && focus?.isDescendant(of: dialog) == false
        guard escapeCloses else { throw Failure(reason: "Escape did not close Reminders and return focus") }

        dialog = try await openReminders(request, in: surface)
        try chatKey(dialog.table, 36)
        try await wait("Read the Captain’s reminder history") {
            dialog.mode == .history && !dialog.loading && dialog.rows.lines.contains { $0.id == request.fireID }
        }
        let retention = dialog.status.stringValue
        guard dialog.table.accessibilityLabel() == "Reminder executions", dialog.toggle.title == "Schedule",
            !dialog.openAnswer.isHidden, retention == "History is kept for 30 days.", window.firstResponder === dialog.table
        else { throw Failure(reason: "History did not replace the schedule with the execution log") }
        let historyFireIds = dialog.rows.lines.map(\.id)
        try select(request.fireID, in: dialog)
        guard let answer = dialog.rows.answer(at: dialog.table.selectedRow),
            answer.chatID == request.answerChatID, answer.messageID == request.answerMessageID,
            dialog.openAnswer.isEnabled
        else { throw Failure(reason: "The fire does not lead to the Captain’s answer") }
        let executionDetail = dialog.detail.stringValue
        guard executionDetail.hasPrefix(request.reminderTitle), executionDetail.contains("Executed (your time): ") else {
            throw Failure(reason: "The execution lacks its time and title")
        }
        try capture(surface, to: output.appendingPathComponent("nova-history.png"))

        try chatKey(dialog.table, 36)
        guard surface.openReminders == nil else { throw Failure(reason: "Return did not open the answer") }
        try await wait("Show the Captain’s answer") {
            client.chatID == request.answerChatID && !client.isReading
                && visible(in: surface, matching: [request.answerContent]).map(\.id) == [request.answerMessageID]
        }
        let rendered = visible(in: surface, matching: [request.answerContent])
        let answerFocused = window.firstResponder === surface.editor
        guard answerFocused else { throw Failure(reason: "Opening the answer left focus outside the conversation") }
        try capture(surface, to: output.appendingPathComponent("nova.png"))
        return RemindersReport(
            agentId: request.agentID, reminderId: request.reminderID, reminderTitle: line.title,
            scheduleSummary: line.summary, fireId: request.fireID, answerChatId: request.answerChatID,
            answerMessageId: rendered[0].id, renderedAnswer: rendered[0].content,
            scheduledIds: scheduledIds, historyFireIds: historyFireIds, detail: detail,
            executionDetail: executionDetail, dialogLabel: dialog.accessibilityLabel() ?? "",
            listLabel: listLabel, historyLabel: dialog.table.accessibilityLabel() ?? "",
            retention: retention, keyboard: true, escapeCloses: escapeCloses, tabLoop: tabLoop,
            answerFocused: answerFocused)
    }

    /// Opens the Captain's profile from its sidebar row, then Reminders from the profile.
    private static func openReminders(_ request: RemindersRequest, in surface: Surface) async throws -> RemindersDialog {
        guard let row = surface.buttons.first(where: { surface.sidebarRow($0)?.chat?.captainID == request.agentID }),
            let menu = surface.sidebarMenu(row), let item = menu.item(withTitle: "Profile"), item.isEnabled
        else { throw Failure(reason: "The Captain’s sidebar row has no Profile action") }
        menu.performActionForItem(at: menu.index(of: item))
        try await wait("Show the Captain’s profile") {
            surface.openCaptainProfile?.profile?.agentID == request.agentID
        }
        guard let profile = surface.openCaptainProfile,
            let button = buttons(in: profile).first(where: { $0.title == "Reminders" })
        else { throw Failure(reason: "The Captain profile has no Reminders button") }
        try hit(button, in: surface)
        try await wait("Open Reminders from the profile") {
            surface.openCaptainProfile == nil && surface.openReminders != nil
        }
        guard let dialog = surface.openReminders, dialog.agentID == request.agentID else {
            throw Failure(reason: "Reminders did not open for this Captain")
        }
        try await wait("Read the Captain’s scheduled reminders") {
            !dialog.loading && dialog.mode == .schedule && dialog.rows.lines.contains { $0.id == request.reminderID }
        }
        guard surface.window?.firstResponder === dialog.table else {
            throw Failure(reason: "Reminders opened without focusing its list")
        }
        return dialog
    }

    /// Moves the selection with the arrow keys, as a keyboard user would.
    private static func select(_ id: String, in dialog: RemindersDialog) throws {
        guard let target = dialog.rows.lines.firstIndex(where: { $0.id == id }), dialog.table.selectedRow == 0 else {
            throw Failure(reason: "Missing \(id) or no initial selection")
        }
        for _ in 0..<target { try arrowDown(dialog.table) }
        guard dialog.table.selectedRow == target, dialog.detail.stringValue == dialog.rows.detail(at: target) else {
            throw Failure(reason: "Arrow keys did not select \(id)")
        }
    }

    private static func verifyTabLoop(_ dialog: RemindersDialog) throws -> Bool {
        var view: NSView = dialog.table
        var seen: [NSView] = []
        while let next = view.nextKeyView, !seen.contains(where: { $0 === next }) {
            guard next.isDescendant(of: dialog) else { throw Failure(reason: "Tab leaves the Reminders dialog") }
            seen.append(next)
            view = next
        }
        guard seen.last === dialog.table, seen.contains(where: { $0 === dialog.toggle }),
            seen.contains(where: { $0 === dialog.done })
        else { throw Failure(reason: "Incomplete Reminders tab loop") }
        return true
    }

    private static func buttons(in view: NSView) -> [NSButton] {
        view.subviews.flatMap { ($0 as? NSButton).map { [$0] } ?? buttons(in: $0) }
    }

    /// A real Down Arrow key event, with the function-key character the table interprets.
    private static func arrowDown(_ view: NSView) throws {
        let key = String(Character(UnicodeScalar(UInt16(NSDownArrowFunctionKey))!))
        guard let window = view.window, window.firstResponder === view,
            let event = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: [.numericPad, .function],
                timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                context: nil, characters: key, charactersIgnoringModifiers: key, isARepeat: false, keyCode: 125)
        else { throw Failure(reason: "Missing keyboard target for Down Arrow") }
        view.keyDown(with: event)
    }
}
