import HausAppModel
import HausModels
import HausUI
import SwiftUI

/// The Inbox tab's root and one Decision full screen (specs/ios-app.md,
/// Inbox). One and done: an answered Decision leaves, and the next one opens
/// in its place.
extension AuthenticatedHausView {
    var inboxRoot: some View {
        DecisionsInboxView(
            decisions: store.decisionPresentations,
            selectedID: selectedDecisionID,
            viewerName: store.viewerFirstName,
            sentTo: decisionSentTo,
            onOpen: { router.open(.decision(decisionID: $0)) },
            onAsk: { router.composeTask() },
            onRefresh: { await store.decisions.refresh() },
            onDismissSent: { store.decisions.dismissSent() }
        )
        .toolbar { viewerAvatar }
    }

    func decisionDestination(_ decisionID: String) -> some View {
        Group {
            if let open = store.decisions.decision(id: decisionID) {
                DecisionDetailView(
                    decision: store.decisionPresentation(open),
                    sentTo: decisionSentTo,
                    onAnswer: { answer in
                        let next = store.decisions.next(after: decisionID)?.id
                        guard await store.answerDecision(decisionID, answer) else { return false }
                        advanceDecision(from: decisionID, to: next)
                        return true
                    },
                    onOpenAttachment: { try await store.downloadAttachment($0) },
                    onDismissSent: { store.decisions.dismissSent() }
                )
                .id(decisionID)
            } else {
                EmptyDetail(hint: store.decisions.open == nil ? nil : "This Decision is closed")
            }
        }
        .task {
            if store.decisions.open == nil { await store.decisions.refresh() }
        }
    }

    /// A push for an open Decision opens it in the Inbox, once the Inbox
    /// holds it; any other message push lands on its conversation.
    var pushRouteLookups: PushRouteLookups {
        PushRouteLookups(
            captainOf: { store.chatsByID[$0]?.captainID },
            decisionOf: { store.decisions.decision(messageID: $0)?.id }
        )
    }

    /// The Decision beside the Inbox's list.
    private var selectedDecisionID: String? {
        guard case .split(.decision(let decisionID)?, _, _) = router.panes(.inbox) else { return nil }
        return decisionID
    }

    private var decisionSentTo: String? {
        store.decisions.lastSent.flatMap { store.actorPresentation(agentID: $0.askerAgentID, userID: nil)?.name }
    }

    /// Replaces the answered Decision with the next one, or goes back to the
    /// Inbox when none is left.
    private func advanceDecision(from decisionID: String, to next: String?) {
        let tab = router.selectedTab
        var path = router.path(tab)
        guard path.last == .decision(decisionID: decisionID) else { return }
        path.removeLast()
        if let next { path.append(.decision(decisionID: next)) }
        router.setPath(path, for: tab)
    }
}

extension HausStore {
    /// Sends an answer from a card or the Decision screen. True once the
    /// Server took it, or the Decision had already closed and there is
    /// nothing left to send.
    func answerDecision(_ decisionID: String, _ answer: DecisionAnswer) async -> Bool {
        do {
            _ = try await decisions.answer(decisionID, answer)
            return true
        } catch {
            Self.logger.error("Answering a decision failed: \(error.localizedDescription, privacy: .public)")
            return false
        }
    }
}
