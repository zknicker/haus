import Foundation
import HausAppModel
import HausModels
import HausTransport

/// The Server's answer for one Captain's profile. A nil Project, Machine or model
/// means the Server did not return it, never a guessed value.
package struct CaptainProfile: Equatable, Sendable {
    package struct Machine: Equatable, Sendable {
        package let name: String
        package let online: Bool
    }

    package let agentID: String
    package let name: String
    package let handle: String
    package let about: String?
    package let project: String?
    package let machine: Machine?
    package let model: String
    package let effort: String?
    package let created: Date
    package let stopped: Bool

    package var fields: [(label: String, value: String)] {
        [
            ("Name", name),
            ("Handle", "@" + handle),
            ("Description", about ?? "No description"),
            ("Project", project ?? "No home Project"),
            ("Machine", machine.map { $0.name + ($0.online ? "" : " (offline)") } ?? "Machine unavailable"),
            ("Model", model + (effort.map { " · " + $0.capitalized } ?? "")),
            ("Created", created.formatted(date: .abbreviated, time: .omitted)),
        ]
    }
}

package enum CaptainProfileError: LocalizedError {
    case missing

    package var errorDescription: String? { "This Captain is no longer on the Server." }
}

extension Conversation {
    package func startAgent(_ id: String) async throws -> Bool {
        guard canStopAgents, let ticket = scope.ticket else { throw ServerScopeError.serverUnavailable }
        let state: AgentDeliveryState = try await client.mutation(
            "agent.start", input: AgentTarget(agentID: id, serverID: ticket.serverID))
        guard scope.isCurrent(ticket), state.agentID == id else { throw ServerScopeError.serverUnavailable }
        sidebar.refresh()
        return !state.stopped
    }

    /// Reads the Captain, its home Project and Machine together for the current Server.
    package func captainProfile(agentID: String) async throws -> CaptainProfile {
        guard let ticket = scope.ticket else { throw ServerScopeError.serverUnavailable }
        let input = ServerScopeInput(serverID: ticket.serverID)
        async let projectRead = client.call(ProjectProcedures.list, input)
        async let computerRead: [ComputerSummary] = client.query("computer.list", input: input)
        let agents: [AgentSummary] = try await client.query("agent.list", input: input)
        let projects = try await projectRead
        let computers = try await computerRead
        try Task.checkCancellation()
        guard scope.isCurrent(ticket) else { throw ServerScopeError.serverUnavailable }
        guard let agent = agents.first(where: { $0.id == agentID }) else { throw CaptainProfileError.missing }
        let computer = computers.first { $0.id == agent.computerID }
        let modelID = agent.effectiveModelID ?? agent.desiredModelID
        let label = computer?.reportedInventory?.runtimes.flatMap(\.models).first { $0.id == modelID }?.label
        return CaptainProfile(
            agentID: agent.id, name: agent.displayName, handle: agent.handle,
            about: agent.description.flatMap { $0.isEmpty ? nil : $0 },
            project: projects.first { $0.homeAgentIDs.contains(agent.id) }?.name,
            machine: computer.map {
                .init(name: $0.name ?? "Machine", online: $0.health == .healthy || $0.health == .degraded)
            },
            model: label ?? modelID,
            effort: (agent.effectiveReasoningEffort ?? agent.desiredReasoningEffort)?.rawValue,
            created: agent.createdAt, stopped: agent.availability == .stopped)
    }
}
