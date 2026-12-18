import Foundation
import HausAppModel
import HausModels
import HausTransport

/// One Captain's own skills and the host skills its Computer offers to import, as the
/// Server last heard them from that Computer.
package struct CaptainSkills: Equatable, Sendable {
    package struct Skill: Equatable, Sendable, Decodable {
        package let name: String
        package let description: String
    }

    package struct Source: Equatable, Sendable, Decodable {
        package let id: String
        package let name: String
        package let description: String
        package let source: String
    }

    package enum Import: Equatable, Sendable {
        case accepted, applied, failed(String)
    }

    package let agentID: String
    package let captainName: String
    package let computerID: String
    package let machine: String
    package let online: Bool
    package let skills: [Skill]
    package let sources: [Source]
    /// This Captain's imports by the `requestId` that `agent.importSkill` answered with.
    package let imports: [String: Import]

    package var addable: [Source] {
        let owned = Set(skills.map(\.name))
        return sources.filter { !owned.contains($0.name) }
    }

    package static func title(_ name: String) -> String {
        let parts = name.split(separator: ":", maxSplits: 1).map(String.init)
        let fold = { (text: String) in text.lowercased().split(whereSeparator: { "-_ :".contains($0) }).joined(separator: " ") }
        let base = parts.count == 2 && fold(parts[0]) == fold(parts[1]) ? parts[1] : name
        let words = base.split(whereSeparator: { "-_ \t\n".contains($0) }).map { part -> String in
            let lower = part.lowercased()
            if let known = acronyms[lower] { return known }
            return lower.prefix(1).uppercased() + String(lower.dropFirst())
        }
        return words.joined(separator: " ")
    }

    private static let acronyms: [String: String] = [
        "ai": "AI", "api": "API", "ci": "CI", "cli": "CLI", "codex": "Codex", "css": "CSS", "csv": "CSV",
        "github": "GitHub", "html": "HTML", "json": "JSON", "llm": "LLM", "mcp": "MCP", "openai": "OpenAI",
        "pdf": "PDF", "pr": "PR", "sdk": "SDK", "ui": "UI", "url": "URL",
    ]
}

package enum CaptainSkillsError: LocalizedError {
    case missingCaptain, missingMachine

    package var errorDescription: String? {
        switch self {
        case .missingCaptain: "This Captain is no longer on the Server."
        case .missingMachine: "This Captain’s machine is no longer attached."
        }
    }
}

/// `computer.onUpdated` names the Computer whose reported inventory changed.
package struct ComputerUpdate: Decodable, Sendable {
    package let computerId: String
}

extension Conversation {
    package func captainSkills(agentID: String) async throws -> CaptainSkills {
        guard let ticket = scope.ticket else { throw ServerScopeError.serverUnavailable }
        let input = ServerScopeInput(serverID: ticket.serverID)
        async let computerRead: [SkillComputer] = client.query("computer.list", input: input)
        let agents: [AgentSummary] = try await client.query("agent.list", input: input)
        let computers = try await computerRead
        try Task.checkCancellation()
        guard scope.isCurrent(ticket) else { throw ServerScopeError.serverUnavailable }
        guard let agent = agents.first(where: { $0.id == agentID }) else { throw CaptainSkillsError.missingCaptain }
        guard let computer = computers.first(where: { $0.id == agent.computerID }) else {
            throw CaptainSkillsError.missingMachine
        }
        let inventory = computer.reportedInventory
        var imports: [String: CaptainSkills.Import] = [:]
        for record in inventory?.agentSkillImports ?? [] where record.agentId == agentID && imports[record.requestId] == nil {
            imports[record.requestId] = switch record.status {
            case "applied": .applied
            case "failed": .failed(record.error ?? "The Computer did not say why.")
            default: .accepted
            }
        }
        return CaptainSkills(
            agentID: agentID, captainName: agent.displayName, computerID: computer.id,
            machine: inventory?.name ?? computer.name ?? "Machine",
            online: computer.health == "healthy" || computer.health == "degraded",
            skills: inventory?.agentSkills?.first { $0.agentId == agentID }?.skills ?? [],
            sources: inventory?.importableSkills ?? [], imports: imports)
    }

    /// Asks the Captain's Computer to copy one host skill. The Computer reports the copy
    /// through its inventory, so the caller reads skills again on `computer.onUpdated`.
    /// Returns the request id that the Computer's import record for this copy carries.
    package func importSkill(agentID: String, sourceID: String) async throws -> String {
        guard let ticket = scope.ticket else { throw ServerScopeError.serverUnavailable }
        let receipt: SkillImportReceipt = try await client.mutation(
            "agent.importSkill", input: SkillImportInput(agentId: agentID, serverId: ticket.serverID, sourceId: sourceID))
        guard scope.isCurrent(ticket) else { throw ServerScopeError.serverUnavailable }
        return receipt.requestId
    }

    package func computerUpdates(connected: @escaping @Sendable () async -> Void) -> AsyncThrowingStream<ComputerUpdate, Error>? {
        guard let serverID = scope.serverID else { return nil }
        return client.subscribe("computer.onUpdated", input: ServerScopeInput(serverID: serverID), onConnected: connected)
    }
}

private struct SkillImportInput: Encodable, Sendable {
    let agentId, serverId, sourceId: String
}

private struct SkillImportReceipt: Decodable, Sendable {
    let requestId, status: String
}

/// The skill portion of `computer.list`; the shared model omits these inventory fields.
private struct SkillComputer: Decodable, Sendable {
    struct Inventory: Decodable, Sendable {
        struct Library: Decodable, Sendable {
            let agentId: String
            let skills: [CaptainSkills.Skill]
        }

        struct Record: Decodable, Sendable {
            let agentId, requestId, sourceId, status: String
            let error: String?
        }

        let name: String?
        let agentSkills: [Library]?
        let agentSkillImports: [Record]?
        let importableSkills: [CaptainSkills.Source]?
    }

    let id: String
    let name: String?
    let health: String
    let reportedInventory: Inventory?
}
