import AppKit
import NovaClient

/// Where an answer panel was asked for. The panel only opens if that place is still on screen.
enum DecisionOrigin: Equatable {
    case inbox
    /// The Decision's Message in this chat's transcript.
    case chat(String)
}

extension Surface {
    /// Opens the answer panel for one Inbox row or transcript Message. Either only names the
    /// Decision, so the panel reads the current question and options first; a Decision that
    /// closed in the meantime leaves the Inbox and the transcript instead of opening.
    func openDecision(id: String, from origin: DecisionOrigin = .inbox, opener: NSView? = nil) {
        guard activeDialog == nil, openingDecision == nil else { return }
        openingDecision = id
        Task { [weak self] in
            guard let self else { return }
            defer { openingDecision = nil }
            do {
                let decision = try await client.openDecision(id: id)
                guard activeDialog == nil, window != nil, stillShows(origin, decision.decision.chatID) else { return }
                let dialog = DecisionDialog(decision, asker: client.askerName(decision))
                dialog.present(in: self, focus: dialog.answer, returning: opener)
                window?.makeFirstResponder(dialog.initialFocus)
            } catch {
                print("Couldn’t open the Decision", error.localizedDescription)
                client.reloadDecisions()
                let message = (error as? DecisionGone)?.errorDescription ?? "Couldn’t open this Decision."
                NSAccessibility.post(element: self, notification: .announcementRequested,
                    userInfo: [.announcement: message, .priority: NSAccessibilityPriorityLevel.high.rawValue])
            }
        }
    }

    var decisionDialog: DecisionDialog? { activeDialog as? DecisionDialog }

    /// A late read must not cover a different page, such as after switching chats meanwhile.
    private func stillShows(_ origin: DecisionOrigin, _ decisionChat: String) -> Bool {
        switch origin {
        case .inbox: client.sections.current == .inbox
        case .chat(let chat):
            client.sections.current == nil && client.chatID == chat && decisionChat == chat
                && !transcript.view.isHiddenOrHasHiddenAncestor
        }
    }
}
