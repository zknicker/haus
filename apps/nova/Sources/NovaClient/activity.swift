import Foundation
import HausModels
import HausTransport

package struct ActivityCaptain: Equatable, Sendable {
    package let id: String
    package let name: String
}

/// The Server Activity log as one page of settled turns, narrowed to one Captain or none.
@MainActor package final class Activity {
    package struct Page: Sendable {
        package let captainID: String?
        package let turns: [AgentTurn]
    }

    package private(set) var captainID: String?
    package private(set) var page: Page?
    package private(set) var captains: [ActivityCaptain] = []
    /// Completed reads, so a reload is observable even when it returns the same turns.
    package private(set) var reads = 0
    private var serverID: String?

    package var filterTitle: String {
        guard let captainID else { return "All Captains" }
        return captains.first { $0.id == captainID }?.name ?? "1 Captain"
    }

    package func turn(_ runID: String) -> AgentTurn? { page?.turns.first { $0.runID == runID } }

    package func captainName(_ agentID: String) -> String {
        captains.first { $0.id == agentID }?.name ?? agentID
    }

    /// Returns whether the narrowing changed and the log needs a fresh read.
    func choose(_ captainID: String?) -> Bool {
        guard captainID != self.captainID else { return false }
        self.captainID = captainID
        return true
    }

    func load(_ client: TRPCClient, serverID: String) async throws -> [SectionRow] {
        if serverID != self.serverID {
            self.serverID = serverID
            captainID = nil
            page = nil
            captains = []
        }
        let filter = captainID
        let scope = ServerScopeInput(serverID: serverID)
        async let roster: [AgentSummary] = client.query("agent.list", input: scope)
        let result = try await client.call(
            ActivityProcedures.serverTurns, ActivityTurnsInput(agentIDs: filter.map { [$0] }, serverID: serverID))
        let agents = try await roster
        try Task.checkCancellation()
        captains = agents.map { ActivityCaptain(id: $0.id, name: $0.displayName) }
            .sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
        page = Page(captainID: filter, turns: result.turns)
        reads += 1
        return result.turns.map { turn in
            SectionRow(id: turn.runID, title: Self.headline(turn), detail: detail(turn))
        }
    }

    package static func headline(_ turn: AgentTurn) -> String {
        if let summary = turn.summary?.trimmingCharacters(in: .whitespacesAndNewlines), !summary.isEmpty {
            return summary
        }
        return switch turn.status {
        case .completed: turn.outputProduced ? "Replied" : "Checked in"
        case .failed: "Turn failed"
        case .interrupted: "Turn stopped"
        }
    }

    package func detail(_ turn: AgentTurn) -> String {
        let time = turn.startedAt.formatted(date: .abbreviated, time: .shortened)
        return captainName(turn.agentID) + "  ·  " + turn.status.rawValue.capitalized + "  ·  " + time
    }
}

struct ActivityTurnsInput: Encodable, Sendable {
    let agentIDs: [String]?
    let limit = 30
    let serverID: String

    enum CodingKeys: String, CodingKey {
        case limit
        case agentIDs = "agentIds"
        case serverID = "serverId"
    }
}

enum ActivityProcedures {
    static let serverTurns = HausProcedure<ActivityTurnsInput, ServerTurnsPage>.query("agent.serverTurns")
}

extension Conversation {
    /// Narrow Activity to one Captain, or to every Captain with nil, and read it again.
    package func filterActivity(_ captainID: String?) {
        guard sections.activity.choose(captainID) else { return }
        sections.show(.activity, chats: chats)
        changed()
    }
}
