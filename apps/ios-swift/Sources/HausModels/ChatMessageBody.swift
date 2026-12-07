import Foundation

/// What a Message is beyond its text. A kind this build does not know, or a
/// known kind it cannot read, renders as the Message's text, so a Server ahead
/// of the app never breaks a transcript.
public enum ChatMessageBody: Codable, Sendable, Equatable {
    case text
    case agentCreated(CreatedAgentSummary)
    case decision(Decision)
    case decisionReply(DecisionReply)
    case unsupported(String)

    private enum CodingKeys: String, CodingKey {
        case agent, decision, kind, reply
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        let kind = try container.decode(String.self, forKey: .kind)
        switch kind {
        case "text": self = .text
        case "agent-created":
            self = .agentCreated(try container.decode(CreatedAgentSummary.self, forKey: .agent))
        case "decision":
            self = (try? container.decode(Decision.self, forKey: .decision)).map(Self.decision) ?? .unsupported(kind)
        case "decision-reply":
            self = (try? container.decode(DecisionReply.self, forKey: .reply)).map(Self.decisionReply) ?? .unsupported(kind)
        default: self = .unsupported(kind)
        }
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        switch self {
        case .text: try container.encode("text", forKey: .kind)
        case .agentCreated(let agent):
            try container.encode("agent-created", forKey: .kind)
            try container.encode(agent, forKey: .agent)
        case .decision(let decision):
            try container.encode("decision", forKey: .kind)
            try container.encode(decision, forKey: .decision)
        case .decisionReply(let reply):
            try container.encode("decision-reply", forKey: .kind)
            try container.encode(reply, forKey: .reply)
        case .unsupported(let kind): try container.encode(kind, forKey: .kind)
        }
    }

    public var decision: Decision? {
        if case let .decision(decision) = self { decision } else { nil }
    }

    public var decisionReply: DecisionReply? {
        if case let .decisionReply(reply) = self { reply } else { nil }
    }
}
