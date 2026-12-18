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

    /// The Captain who asked, as the sidebar names it.
    package func askerName(_ decision: OpenDecision) -> String {
        chats.first { $0.captainID == decision.decision.askerAgentID }?.peerAgentDisplayName ?? "Captain"
    }
}
