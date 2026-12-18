import AppKit
import HausModels

extension Parity {
    private struct ClaimRequest: Decodable {
        let content, messageID, assigneeID, assigneeName, status: String
        let number: Int
    }

    struct ClaimChipState: Encodable, Equatable {
        let label: String
        let role: String
        let status: String
        let assigneeID: String?
    }

    struct ClaimsReport: Encodable {
        let messageID: String
        let before, saved, reloaded: ClaimChipState
        let statuses, assignees: [String]
        let dialogLabel: String
        let keyboardOpened, escapeRestoredFocus, tabStayedInDialog, saveRestoredFocus: Bool
    }

    static func claims(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(ClaimRequest.self, from: data)
        guard let target = ClaimStatus(rawValue: request.status) else { throw Failure(reason: "Unknown claim status") }
        let id = request.messageID
        let before = try await claimChip(id, content: request.content, in: surface)
        guard before.chip.claim.number == request.number, before.chip.claim.status == .todo,
            before.chip.claim.assigneeAgentID == nil, let window = surface.window
        else { throw Failure(reason: "Expected an unassigned Todo claim before editing") }

        try hit(before.chip, in: surface)
        let cancelled = try claimDialog(in: surface)
        guard window.firstResponder === cancelled.statusMenu else { throw Failure(reason: "The dialog did not focus Status") }
        try chatKey(cancelled.statusMenu, 53)
        let afterEscape = try await claimChip(id, content: request.content, in: surface)
        guard surface.activeDialog == nil, window.firstResponder === afterEscape.chip,
            afterEscape.state == before.state else { throw Failure(reason: "Escape changed the claim or lost the chip's focus") }

        try claimSpace(afterEscape.chip)
        let dialog = try claimDialog(in: surface)
        guard window.firstResponder === dialog.statusMenu else { throw Failure(reason: "Space did not open the dialog on Status") }
        try await wait("Load the chat's Captains") { dialog.assignees != nil }
        var seen: [NSResponder] = [dialog.statusMenu]
        for _ in 0..<4 {
            window.selectNextKeyView(nil)
            guard let next = window.firstResponder as? NSView, next.isDescendant(of: dialog.card) else {
                throw Failure(reason: "Tab left the claim dialog")
            }
            seen.append(next)
        }
        guard seen.contains(where: { $0 === dialog.assigneeMenu }) else { throw Failure(reason: "Tab skipped Assignee") }
        let statuses = dialog.statusMenu.itemTitles
        let assignees = dialog.assigneeMenu.itemTitles
        let statusIndex = dialog.statusMenu.indexOfItem(withRepresentedObject: target.rawValue)
        guard statusIndex >= 0, let assigneeIndex = dialog.assigneeMenu.itemArray.firstIndex(where: {
                $0.representedObject as? String == request.assigneeID
            }) else { throw Failure(reason: "Missing the requested status or Captain") }
        dialog.statusMenu.menu?.performActionForItem(at: statusIndex)
        dialog.assigneeMenu.menu?.performActionForItem(at: assigneeIndex)
        guard dialog.chosenStatus == target, dialog.chosenAssignee == request.assigneeID else {
            throw Failure(reason: "The dialog did not take the chosen values")
        }
        try hit(dialog.save, in: surface)
        try await wait("Save the claim and close the dialog") { surface.activeDialog == nil }
        let saved = try await claimChip(id, content: request.content, in: surface) {
            $0.claim.status == target && $0.claim.assigneeAgentID == request.assigneeID
        }
        let saveRestoredFocus = window.firstResponder === saved.chip

        surface.client.reloadChat()
        try await wait("Read the chat again") { surface.client.isReading || surface.client.messages == nil }
        try await wait("Finish reading the chat") { !surface.client.isReading && surface.client.messages != nil }
        let reloaded = try await claimChip(id, content: request.content, in: surface) {
            $0.claim.status == target && $0.claim.assigneeAgentID == request.assigneeID
        }
        guard reloaded.state.label.hasSuffix(request.assigneeName) else {
            throw Failure(reason: "The chip did not name \(request.assigneeName)")
        }
        try capture(surface, to: output.appendingPathComponent("nova.png"))
        return ClaimsReport(
            messageID: id, before: before.state, saved: saved.state, reloaded: reloaded.state,
            statuses: statuses, assignees: assignees, dialogLabel: dialog.accessibilityLabel() ?? "",
            keyboardOpened: true, escapeRestoredFocus: true, tabStayedInDialog: true,
            saveRestoredFocus: saveRestoredFocus)
    }

    private static func claimChip(
        _ id: String, content: String, in surface: Surface, until ready: (ClaimChip) -> Bool = { _ in true }
    ) async throws -> (chip: ClaimChip, state: ClaimChipState) {
        var found: ClaimChip?
        try await wait("Show the claim chip") {
            guard (try? reveal(id, content: content, in: surface)) != nil,
                let chip = surface.transcript.control(ClaimChip.key(id)) as? ClaimChip,
                chip.window != nil, !chip.isHiddenOrHasHiddenAncestor, !chip.visibleRect.isEmpty, ready(chip)
            else { return false }
            found = chip
            return true
        }
        guard let chip = found, let label = chip.accessibilityLabel(), let role = chip.accessibilityRole() else {
            throw Failure(reason: "The claim chip lacks a label or role")
        }
        let state = ClaimChipState(label: label, role: role.rawValue, status: chip.claim.status.rawValue,
                                   assigneeID: chip.claim.assigneeAgentID)
        return (chip, state)
    }

    private static func claimDialog(in surface: Surface) throws -> ClaimDialog {
        guard let dialog = surface.activeDialog as? ClaimDialog else {
            throw Failure(reason: "Missing claim editor after activating the chip, focus \(String(describing: surface.window?.firstResponder))")
        }
        guard dialog.accessibilitySubrole() == .dialog,
            dialog.isAccessibilityModal() else { throw Failure(reason: "The claim dialog did not open") }
        return dialog
    }

    private static func claimSpace(_ view: NSView) throws {
        guard let window = view.window, window.makeFirstResponder(view), window.firstResponder === view,
            let event = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: [],
                timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                context: nil, characters: " ", charactersIgnoringModifiers: " ", isARepeat: false, keyCode: 49)
        else { throw Failure(reason: "The claim chip did not take keyboard focus") }
        view.keyDown(with: event)
    }
}
