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

/// What an explicit Start from turn details came to. Start only lets new messages reach
/// the Agent again; the Server never resends what Stop cleared.
package enum TurnStartOutcome: Equatable, Sendable {
    /// The Server confirmed the Agent is no longer stopped.
    case started
    /// The Server answered, but the Agent is still stopped.
    case stillStopped
    /// Permission, the Server or the followed run changed before submission.
    case inactive
    case failed(String)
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

    /// Whether turn details may still act for this follow's Agent: the same followed run,
    /// on the same Server, for a viewer the Server lets start and stop Agents.
    package func canStart(_ follow: TurnFollow) -> Bool {
        canStopAgents && turn === follow && server?.id == follow.target.serverID
            && scope.ticket?.serverID == follow.target.serverID
    }

    /// Starts the Agent behind a stopped turn through `agent.start`. A stale target sends nothing.
    package func startAgent(of follow: TurnFollow) async -> TurnStartOutcome {
        guard canStart(follow) else { return .inactive }
        do {
            return try await startAgent(follow.target.agentID) ? .started : .stillStopped
        } catch {
            return .failed(error.localizedDescription)
        }
    }
}
