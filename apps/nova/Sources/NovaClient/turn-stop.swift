import Foundation
import HausAppModel
import HausModels
import HausTransport

/// What a Stop asked from turn details came to. Stop is agent-wide (`agent.stop`): it ends
/// the turn in progress and clears the Agent's queued messages in every chat.
package enum TurnStopOutcome: Equatable, Sendable {
    /// The Server took the stop and the turn is still winding down.
    case stopping
    /// The Agent is stopped and no turn runs.
    case stopped
    /// Permission, the connection or the run changed before submission.
    case inactive
    case denied(String)
    case unconfirmed
}

extension Conversation {
    /// Owners and Admins may stop any Agent, the roles the Server always allows.
    package var canStopAgents: Bool { server?.role == .owner || server?.role == .admin }

    /// Whether the run this follow shows is still engaged here and still running, based on the
    /// latest Server evidence. The stop mutation itself targets the whole Agent.
    package func isRunning(_ follow: TurnFollow) -> Bool {
        guard turn === follow, server?.id == follow.target.serverID else { return false }
        let target = follow.target
        let engaged = engagedRuns.contains { $0.agentID == target.agentID && $0.runID == target.runID }
        return engaged && (follow.journal.map { $0.status == .running } ?? true)
    }

    package func canStop(_ follow: TurnFollow) -> Bool {
        canStopAgents && follow.link == .live && !follow.readFailed && !follow.missing
            && follow.journal != nil && isRunning(follow)
    }

    /// Stops the Agent behind a running turn. A run that ended first sends nothing.
    package func stopAgent(of follow: TurnFollow) async -> TurnStopOutcome {
        guard canStop(follow), let ticket = scope.ticket, ticket.serverID == follow.target.serverID
        else { return .inactive }
        do {
            let state = try await client.call(
                AgentProcedures.stop, AgentTarget(agentID: follow.target.agentID, serverID: ticket.serverID))
            guard scope.isCurrent(ticket), state.agentID == follow.target.agentID, state.stopped else { return .unconfirmed }
            sidebar.refresh()
            return state.running ? .stopping : .stopped
        } catch let error as TRPCError where error.httpStatus == 403 || error.domainCode == "FORBIDDEN" {
            return .denied(error.message)
        } catch {
            print("Agent stop failed", error.localizedDescription)
            return .unconfirmed
        }
    }
}
