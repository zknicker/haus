import Foundation
import HausAppModel
import HausModels
import HausTransport

/// What happened to one answer. A Decision someone else closed first is not a failure:
/// nothing was written, and it leaves the Inbox either way.
package enum DecisionOutcome: Sendable, Equatable {
    case answered
    case alreadyClosed
}

package struct DecisionGone: LocalizedError {
    package var errorDescription: String? { "This Decision no longer exists." }
}

extension Conversation {
    /// Reads the viewer's open Decisions again and returns the one an Inbox row names.
    package func openDecision(id: String) async throws -> OpenDecision {
        let ticket = try scope.requireTicket()
        let open = try await client.call(DecisionProcedures.listOpen, ServerScopeInput(serverID: ticket.serverID))
        guard scope.isCurrent(ticket) else { throw ServerScopeError.serverUnavailable }
        guard let decision = open.first(where: { $0.id == id }) else { throw DecisionGone() }
        return decision
    }

    /// Sends one answer. The Server posts it as an inline reply to the Decision's Message,
    /// so the Inbox and the transcript read again instead of patching either one.
    package func answerDecision(_ id: String, _ answer: DecisionAnswer, nonce: String) async throws
        -> DecisionOutcome
    {
        let ticket = try scope.requireTicket()
        let input = DecisionAnswerInput(serverID: ticket.serverID, decisionID: id, nonce: nonce, answer: answer)
        let outcome: DecisionOutcome
        do {
            _ = try await client.call(DecisionProcedures.answer, input)
            outcome = .answered
        } catch let error as TRPCError where error.domainCode == "CONFLICT" {
            outcome = .alreadyClosed
        }
        guard scope.isCurrent(ticket) else { return outcome }
        reloadSection()
        loadMessages()
        changed()
        return outcome
    }

    /// Reads the open section again, such as after a Decision closed elsewhere.
    package func reloadSection() {
        sections.show(sections.current, chats: chats)
    }

    /// Reads the Inbox and the transcript again after a Decision turned out to be closed,
    /// so neither keeps offering an answer.
    package func reloadDecisions() {
        reloadSection()
        loadMessages()
    }

    /// Task Agents may have no Captain entry in the sidebar.
    package func askerName(_ decision: OpenDecision) -> String {
        if let name = agentName(decision.decision.askerAgentID) { return name }
        if case .task = decision.source { return "Task Agent" }
        return "Captain"
    }
}

extension ChatMessage {
    /// The Decision this Message asks `viewer`, while the last read still shows it open.
    /// Anyone else sees only the question; the Server accepts an answer from its addressee alone.
    package func answerableDecision(viewer: String?) -> Decision? {
        guard let decision = body?.decision, decision.isOpen, decision.messageID == id,
            decision.chatID == chatID, let viewer, decision.addresseeUserID == viewer
        else { return nil }
        return decision
    }
}
