import Foundation

/// Where the next older page of `agent.serverTurns` starts: the last turn's
/// start, ties broken by its run id. Kept as the Server wrote it, so a page
/// boundary never skips or repeats a turn.
public struct ServerTurnsCursor: Codable, Hashable, Sendable {
    public let runID: String
    public let startedAt: String

    public init(runID: String, startedAt: String) {
        self.runID = runID
        self.startedAt = startedAt
    }

    enum CodingKeys: String, CodingKey {
        case runID = "runId"
        case startedAt
    }
}

/// `agent.serverTurns`: every Agent's settled turns on one Server, newest
/// first, a page at a time.
public struct ServerTurnsInput: Encodable, Equatable, Sendable {
    public let before: ServerTurnsCursor?
    public let limit: Int
    public let serverID: String

    public init(before: ServerTurnsCursor?, limit: Int = 30, serverID: String) {
        self.before = before
        self.limit = limit
        self.serverID = serverID
    }

    enum CodingKeys: String, CodingKey {
        case before, limit
        case serverID = "serverId"
    }
}

public struct ServerTurnsPage: Decodable, Sendable {
    public let nextBefore: ServerTurnsCursor?
    public let turns: [AgentTurn]

    public init(nextBefore: ServerTurnsCursor?, turns: [AgentTurn]) {
        self.nextBefore = nextBefore
        self.turns = turns
    }
}

public enum ServerTurnsProcedures {
    public static let serverTurns = HausProcedure<ServerTurnsInput, ServerTurnsPage>.query("agent.serverTurns")
}
