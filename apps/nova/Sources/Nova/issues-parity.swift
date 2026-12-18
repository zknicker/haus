import AppKit
import NovaClient

extension Parity {
    private struct IssueRequest: Decodable {
        let issueID, code, title, taskID, taskTitle, agentID, agentName: String
    }

    struct IssueReport: Encodable {
        let issueID, code, assigneeID, boardStatus, listLabel: String
        let taskIDs, boardColumns, cardText: [String]
        let keyLoopContained, cardKeptFocus, focusReturned, cardVisible, savingLocked: Bool
    }

    static func issues(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(IssueRequest.self, from: data)
        let client = surface.client
        let id = request.issueID
        guard let window = surface.window else { throw Failure(reason: "Missing Nova window") }
        try press("Work", in: surface)
        try await wait("Open the Work list") { client.sections.current == .issues && client.sections.rows != nil }
        let entry = try issueEntry(request.title, in: surface)
        guard let label = entry.accessibilityLabel(), label.contains(request.code), label.contains("Todo"),
            window.makeFirstResponder(entry)
        else { throw Failure(reason: "The Work list did not show the Todo Issue as a focusable row") }
        try hit(entry, in: surface)

        var opened: IssueBoard?
        try await wait("Open the Issue board") {
            opened = surface.activeDialog as? IssueBoard
            return opened?.desk.cards != nil && opened?.superview != nil
        }
        guard let board = opened, let card = board.cards[id], window.firstResponder === card,
            card.accessibilityLabel() == request.code + " " + request.title, card.isAccessibilitySelected(),
            column(of: card, in: board) == .todo
        else { throw Failure(reason: "The board did not open with focus on the Issue's Todo card") }
        guard shows(card, in: board), card.lines.last?.hasSuffix("0 Tasks") == true else {
            throw Failure(reason: "Card failed visibility: \(card.visibleRect) / \(card.bounds), text fits \(card.textFits), \(card.lines)")
        }
        let keyLoop = try walkKeys(from: card, in: board, reaching: board.assigneeMenu)

        guard window.makeFirstResponder(board.assigneeMenu),
            let person = board.assigneeMenu.itemTitles.firstIndex(of: request.agentName)
        else { throw Failure(reason: "The assignee menu did not offer \(request.agentName)") }
        board.assigneeMenu.selectItem(at: person)
        guard board.assigneeMenu.sendAction(board.assigneeMenu.action, to: board.assigneeMenu.target) else {
            throw Failure(reason: "The assignee menu did not send its action")
        }
        let controlsLocked = board.desk.writing == id && !board.statusMenu.isEnabled && !board.assigneeMenu.isEnabled
            && !board.taskMenu.isEnabled && !board.linkButton.isEnabled && board.status.stringValue == "Saving…"
            && !board.status.isHidden
        board.shift(id, by: 1)
        guard controlsLocked, board.desk.card(id)?.status == .todo, board.statusMenu.titleOfSelectedItem == "Todo" else {
            throw Failure(reason: "A second change during the save was not refused visibly")
        }
        try await wait("Assign the Issue") {
            board.desk.writing == nil && board.desk.card(id)?.assignee == .captain(request.agentID)
        }
        guard card.accessibilityHelp()?.contains(request.agentName) == true, board.desk.error == nil,
            board.desk.card(id)?.status == .todo, board.statusMenu.isEnabled, board.status.isHidden
        else {
            throw Failure(reason: "The card did not show its new assignee")
        }

        guard window.makeFirstResponder(card) else { throw Failure(reason: "Could not focus the card") }
        try optionArrow(card, right: true)
        try await wait("Move the card to In progress") {
            board.desk.writing == nil && board.desk.card(id)?.status == .inProgress
        }
        guard board.cards[id] === card, column(of: card, in: board) == .inProgress, window.firstResponder === card,
            card.accessibilityHelp()?.hasPrefix("In progress") == true,
            board.statusMenu.titleOfSelectedItem == "In progress", shows(card, in: board)
        else { throw Failure(reason: "The moved card lost its column, status, visibility or keyboard focus") }

        guard let task = board.taskMenu.itemTitles.firstIndex(of: request.taskTitle) else {
            throw Failure(reason: "The Task menu did not offer \(request.taskTitle)")
        }
        board.taskMenu.selectItem(at: task)
        try hit(board.linkButton, in: surface)
        try await wait("Link the Task") {
            board.desk.writing == nil && board.desk.card(id)?.taskIDs.contains(request.taskID) == true
        }
        guard board.linked.stringValue.contains(request.taskTitle), card.accessibilityHelp()?.hasSuffix("1 Task") == true,
            !board.taskMenu.itemTitles.contains(request.taskTitle), shows(card, in: board),
            card.lines.last?.hasSuffix(request.agentName + "  ·  1 Task") == true
        else { throw Failure(reason: "The board did not show the linked Task on a fitting card: \(card.lines)") }
        let png = try surface.renderer.snapshot(surface.scene, time: surface.time, overlays: [board])
        try png.write(to: output.appendingPathComponent("nova-board.png"))

        guard window.makeFirstResponder(card) else { throw Failure(reason: "Could not refocus the card") }
        try chatKey(card, 53)
        guard surface.activeDialog == nil, board.superview == nil else {
            throw Failure(reason: "Escape did not close the Issue board")
        }
        var listed = ""
        try await wait("Find the Issue and its new status in the Work list") {
            listed = (try? issueEntry(request.title, in: surface))?.accessibilityLabel() ?? ""
            return listed.contains(request.code) && listed.contains(IssueStatus.inProgress.title)
        }
        let returned = (window.firstResponder as? NSButton)?.accessibilityLabel()?.hasPrefix(request.title) == true
        guard returned else { throw Failure(reason: "Closing the board did not return focus to the Issue row") }
        try capture(surface, to: output.appendingPathComponent("nova.png"))
        guard let saved = board.desk.card(id), case .captain(let assignee)? = saved.assignee else {
            throw Failure(reason: "The board lost the assigned Issue")
        }
        return IssueReport(
            issueID: id, code: saved.code, assigneeID: assignee, boardStatus: saved.status.rawValue,
            listLabel: listed, taskIDs: saved.taskIDs, boardColumns: board.columns.map(\.status.title),
            cardText: card.lines, keyLoopContained: keyLoop, cardKeptFocus: true, focusReturned: returned,
            cardVisible: true, savingLocked: controlsLocked)
    }

    /// Lays the board out, then proves the whole card is on screen in its column and its text fits.
    private static func shows(_ card: IssueCardButton, in board: IssueBoard) -> Bool {
        board.layoutSubtreeIfNeeded()
        let visible = card.visibleRect
        return visible.width >= card.bounds.width - 1 && visible.height >= card.bounds.height - 1 && card.textFits
    }

    private static func column(of card: IssueCardButton, in board: IssueBoard) -> IssueStatus? {
        board.columns.first { $0.stack === card.superview }?.status
    }

    /// Follows Tab order from a card and proves it reaches a control and comes back without leaving the board.
    private static func walkKeys(from start: NSView, in board: IssueBoard, reaching goal: NSView) throws -> Bool {
        var view = start
        var reached = false
        for _ in 0..<64 {
            guard let next = view.nextKeyView, next.isDescendant(of: board) else {
                throw Failure(reason: "Tab left the Issue board")
            }
            view = next
            reached = reached || view === goal
            if view === start { return reached }
        }
        throw Failure(reason: "Tab did not cycle inside the Issue board")
    }

    private static func optionArrow(_ view: NSView, right: Bool) throws {
        let text = right ? "\u{F703}" : "\u{F702}"
        guard let window = view.window, window.firstResponder === view,
            let event = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: [.option, .function, .numericPad],
                timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil,
                characters: text, charactersIgnoringModifiers: text, isARepeat: false, keyCode: right ? 124 : 123)
        else { throw Failure(reason: "Missing keyboard target for Option-arrow") }
        view.keyDown(with: event)
    }

    /// Pages the Work list until a row for the Issue is on screen.
    private static func issueEntry(_ title: String, in surface: Surface) throws -> TargetButton {
        while true {
            if let row = surface.buttons.first(where: { $0.isEnabled && $0.accessibilityLabel()?.hasPrefix(title) == true }) {
                return row
            }
            let start = surface.scene.sectionScroll
            guard let window = surface.window,
                let page = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: .function,
                    timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil,
                    characters: "\u{F72D}", charactersIgnoringModifiers: "\u{F72D}", isARepeat: false, keyCode: 121)
            else { throw Failure(reason: "Could not page the Work list") }
            surface.keyDown(with: page)
            guard surface.scene.sectionScroll > start else { throw Failure(reason: "Missing Issue row \(title)") }
        }
    }
}
