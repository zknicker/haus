import Foundation

/// The private voice layer and pickup reaction (`agent.conversationStyle`).
/// Owners, Admins, and the Agent itself read it. A nil emoji is the default 👀.
public struct AgentConversationStyle: Decodable, Hashable, Sendable {
    public let conversationStyle: String?
    public let signatureEmoji: String?

    public init(conversationStyle: String?, signatureEmoji: String?) {
        self.conversationStyle = conversationStyle
        self.signatureEmoji = signatureEmoji
    }
}

/// `agent.updateConversationStyle`. An outer nil leaves a field alone; an
/// inner nil clears it.
public struct UpdateAgentConversationStyleInput: Encodable, Equatable, Sendable {
    public let agentID: String
    public let serverID: String
    public let conversationStyle: String??
    public let signatureEmoji: String??

    public init(agentID: String, serverID: String, conversationStyle: String??, signatureEmoji: String??) {
        self.agentID = agentID
        self.serverID = serverID
        self.conversationStyle = conversationStyle
        self.signatureEmoji = signatureEmoji
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(agentID, forKey: .agentID)
        try container.encode(serverID, forKey: .serverID)
        if let conversationStyle { try container.encode(conversationStyle, forKey: .conversationStyle) }
        if let signatureEmoji { try container.encode(signatureEmoji, forKey: .signatureEmoji) }
    }

    enum CodingKeys: String, CodingKey {
        case conversationStyle, signatureEmoji
        case agentID = "agentId"
        case serverID = "serverId"
    }
}

/// `agent.setColor`: one of `agentColorPresets`, or nil for the derived colour.
public struct SetAgentColorInput: Encodable, Equatable, Sendable {
    public let agentID: String
    public let color: String?
    public let serverID: String

    public init(agentID: String, color: String?, serverID: String) {
        self.agentID = agentID
        self.color = color
        self.serverID = serverID
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(agentID, forKey: .agentID)
        try container.encode(color, forKey: .color)
        try container.encode(serverID, forKey: .serverID)
    }

    enum CodingKeys: String, CodingKey {
        case color
        case agentID = "agentId"
        case serverID = "serverId"
    }
}

/// `agent.setHome`: moves a Captain's home to another Project.
public struct AgentSetHomeInput: Encodable, Equatable, Sendable {
    public let agentID: String
    public let projectID: String
    public let serverID: String

    public init(agentID: String, projectID: String, serverID: String) {
        self.agentID = agentID
        self.projectID = projectID
        self.serverID = serverID
    }

    enum CodingKeys: String, CodingKey {
        case agentID = "agentId"
        case projectID = "projectId"
        case serverID = "serverId"
    }
}

public struct AgentHome: Decodable, Hashable, Sendable {
    public let agentID: String
    public let homeProjectID: String

    enum CodingKeys: String, CodingKey {
        case agentID = "agentId"
        case homeProjectID = "homeProjectId"
    }
}

/// What a pending Machine change waits for.
public enum AgentMachineWait: String, Decodable, Hashable, Sendable {
    case turn
    case script
    case drive
    case machine
}

public struct AgentMachineChange: Decodable, Hashable, Sendable {
    public let computerID: String
    public let fromLastSynced: Bool
    public let waitingFor: AgentMachineWait

    enum CodingKeys: String, CodingKey {
        case fromLastSynced, waitingFor
        case computerID = "computerId"
    }
}

/// `agent.machine` and the `agent.setMachine` result.
public struct AgentMachine: Decodable, Hashable, Sendable {
    public let agentID: String
    public let change: AgentMachineChange?
    public let computerID: String

    enum CodingKeys: String, CodingKey {
        case change
        case agentID = "agentId"
        case computerID = "computerId"
    }
}

/// `agent.setMachine`. Naming the current Machine cancels a pending change;
/// `fromLastSynced` moves without waiting for an offline old Machine.
public struct AgentSetMachineInput: Encodable, Equatable, Sendable {
    public let agentID: String
    public let computerID: String
    public let fromLastSynced: Bool
    public let serverID: String

    public init(agentID: String, computerID: String, fromLastSynced: Bool, serverID: String) {
        self.agentID = agentID
        self.computerID = computerID
        self.fromLastSynced = fromLastSynced
        self.serverID = serverID
    }

    enum CodingKeys: String, CodingKey {
        case fromLastSynced
        case agentID = "agentId"
        case computerID = "computerId"
        case serverID = "serverId"
    }
}

public enum AgentResetKind: String, Encodable, Sendable {
    case session
    case full
}

public struct AgentResetInput: Encodable, Equatable, Sendable {
    public let agentID: String
    public let kind: AgentResetKind
    public let serverID: String

    public init(agentID: String, kind: AgentResetKind, serverID: String) {
        self.agentID = agentID
        self.kind = kind
        self.serverID = serverID
    }

    enum CodingKeys: String, CodingKey {
        case kind
        case agentID = "agentId"
        case serverID = "serverId"
    }
}

/// `agent.delete` takes the Captain's display name as its confirmation.
public struct DeleteAgentInput: Encodable, Equatable, Sendable {
    public let agentID: String
    public let confirmation: String
    public let serverID: String

    public init(agentID: String, confirmation: String, serverID: String) {
        self.agentID = agentID
        self.confirmation = confirmation
        self.serverID = serverID
    }

    enum CodingKeys: String, CodingKey {
        case confirmation
        case agentID = "agentId"
        case serverID = "serverId"
    }
}

public struct AgentDeleted: Decodable, Equatable, Sendable {
    public let agentID: String

    enum CodingKeys: String, CodingKey {
        case agentID = "agentId"
    }
}

extension AgentProcedures {
    public static let conversationStyle = HausProcedure<AgentTarget, AgentConversationStyle>
        .query("agent.conversationStyle")
    public static let updateConversationStyle = HausProcedure<UpdateAgentConversationStyleInput, AgentConversationStyle>
        .mutation("agent.updateConversationStyle")
    public static let setColor = HausProcedure<SetAgentColorInput, AgentSummary>.mutation("agent.setColor")
    public static let setHome = HausProcedure<AgentSetHomeInput, AgentHome>.mutation("agent.setHome")
    public static let machine = HausProcedure<AgentTarget, AgentMachine>.query("agent.machine")
    public static let setMachine = HausProcedure<AgentSetMachineInput, AgentMachine>.mutation("agent.setMachine")
    public static let restart = HausProcedure<AgentTarget, AgentDeliveryState>.mutation("agent.restart")
    public static let reset = HausProcedure<AgentResetInput, AgentDeliveryState>.mutation("agent.reset")
    public static let delete = HausProcedure<DeleteAgentInput, AgentDeleted>.mutation("agent.delete")
}
