import AppKit
import NovaClient

extension Surface {
    /// Opens the answer panel for one Inbox row. The row only names the Decision, so the
    /// panel reads the current question and options first; a Decision that closed in the
    /// meantime leaves the Inbox instead of opening.
    func openDecision(id: String) {
        guard activeDialog == nil, openingDecision == nil else { return }
        openingDecision = id
        Task { [weak self] in
            guard let self else { return }
            defer { openingDecision = nil }
            do {
                let decision = try await client.openDecision(id: id)
                guard activeDialog == nil, client.sections.current == .inbox, window != nil else { return }
                let dialog = DecisionDialog(decision, asker: client.askerName(decision))
                dialog.present(in: self, focus: dialog.answer)
                window?.makeFirstResponder(dialog.initialFocus)
            } catch {
                print("Couldn’t open the Decision", error.localizedDescription)
                client.reloadSection()
                let message = (error as? DecisionGone)?.errorDescription ?? "Couldn’t open this Decision."
                NSAccessibility.post(element: self, notification: .announcementRequested,
                    userInfo: [.announcement: message, .priority: NSAccessibilityPriorityLevel.high.rawValue])
            }
        }
    }

    var decisionDialog: DecisionDialog? { activeDialog as? DecisionDialog }
}
