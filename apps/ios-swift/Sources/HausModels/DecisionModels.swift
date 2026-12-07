import Foundation

/// One question an Agent put to one named person (ADR 0066,
/// specs/decisions.md), anchored to its Message. Each status carries exactly
/// the facts that status has; nothing reopens.
public struct Decision: Codable, Identifiable, Sendable, Equatable {
    public let id: String
    public let addresseeUserID: String
    public let askerAgentID: String
    public let chatID: String
    public let messageID: String
    public let createdAt: Date
    /// Only ever a label: the Server enforces nothing at this time.
    public let dueAt: Date?
    public let question: String
    public let evidence: String
    public let options: [String]
    public let recommendedIndex: Int
    public let status: DecisionStatus

    public init(
        id: String,
        addresseeUserID: String,
        askerAgentID: String,
        chatID: String,
        messageID: String,
        createdAt: Date,
        dueAt: Date? = nil,
        question: String,
        evidence: String,
        options: [String],
        recommendedIndex: Int,
        status: DecisionStatus
    ) {
        self.id = id
        self.addresseeUserID = addresseeUserID
        self.askerAgentID = askerAgentID
        self.chatID = chatID
        self.messageID = messageID
        self.createdAt = createdAt
        self.dueAt = dueAt
        self.question = question
        self.evidence = evidence
        self.options = options
        self.recommendedIndex = recommendedIndex
        self.status = status
    }

    public var isOpen: Bool { status == .open }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(String.self, forKey: .id)
        addresseeUserID = try container.decode(String.self, forKey: .addresseeUserID)
        askerAgentID = try container.decode(String.self, forKey: .askerAgentID)
        chatID = try container.decode(String.self, forKey: .chatID)
        messageID = try container.decode(String.self, forKey: .messageID)
        createdAt = try container.decode(Date.self, forKey: .createdAt)
        dueAt = try container.decodeIfPresent(Date.self, forKey: .dueAt)
        question = try container.decode(String.self, forKey: .question)
        evidence = try container.decode(String.self, forKey: .evidence)
        options = try container.decode([String].self, forKey: .options)
        recommendedIndex = try container.decode(Int.self, forKey: .recommendedIndex)
        switch try container.decode(String.self, forKey: .status) {
        case "open":
            status = .open
        case "answered":
            status = .answered(
                answerMessageID: try container.decode(String.self, forKey: .answerMessageID),
                optionIndex: try container.decodeIfPresent(Int.self, forKey: .answerOptionIndex),
                closedAt: try container.decode(Date.self, forKey: .closedAt)
            )
        case "withdrawn":
            status = .withdrawn(closedAt: try container.decode(Date.self, forKey: .closedAt))
        case "closed":
            status = .closed(
                reason: try container.decode(DecisionCloseReason.self, forKey: .closeReason),
                closedAt: try container.decode(Date.self, forKey: .closedAt)
            )
        case let other:
            throw DecodingError.dataCorruptedError(
                forKey: .status,
                in: container,
                debugDescription: "Unknown Decision status \(other)"
            )
        }
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(id, forKey: .id)
        try container.encode(addresseeUserID, forKey: .addresseeUserID)
        try container.encode(askerAgentID, forKey: .askerAgentID)
        try container.encode(chatID, forKey: .chatID)
        try container.encode(messageID, forKey: .messageID)
        try container.encode(createdAt, forKey: .createdAt)
        try container.encode(dueAt, forKey: .dueAt)
        try container.encode(question, forKey: .question)
        try container.encode(evidence, forKey: .evidence)
        try container.encode(options, forKey: .options)
        try container.encode(recommendedIndex, forKey: .recommendedIndex)
        switch status {
        case .open:
            try container.encode("open", forKey: .status)
        case let .answered(answerMessageID, optionIndex, closedAt):
            try container.encode("answered", forKey: .status)
            try container.encode(answerMessageID, forKey: .answerMessageID)
            try container.encode(optionIndex, forKey: .answerOptionIndex)
            try container.encode(closedAt, forKey: .closedAt)
        case let .withdrawn(closedAt):
            try container.encode("withdrawn", forKey: .status)
            try container.encode(closedAt, forKey: .closedAt)
        case let .closed(reason, closedAt):
            try container.encode("closed", forKey: .status)
            try container.encode(reason, forKey: .closeReason)
            try container.encode(closedAt, forKey: .closedAt)
        }
    }

    enum CodingKeys: String, CodingKey {
        case id
        case addresseeUserID = "addresseeUserId"
        case askerAgentID = "askerAgentId"
        case chatID = "chatId"
        case messageID = "messageId"
        case createdAt
        case dueAt
        case question
        case evidence
        case options
        case recommendedIndex
        case status
        case answerMessageID = "answerMessageId"
        case answerOptionIndex
        case closedAt
        case closeReason
    }
}

public enum DecisionStatus: Sendable, Equatable {
    case open
    /// `optionIndex` is nil for a free answer.
    case answered(answerMessageID: String, optionIndex: Int?, closedAt: Date)
    case withdrawn(closedAt: Date)
    case closed(reason: DecisionCloseReason, closedAt: Date)
}

/// Why the Server closed a Decision on its own (ADR 0066 rule 5).
public enum DecisionCloseReason: String, Codable, Sendable, Equatable {
    case addresseeLeft = "addressee_left"
    case askerRetired = "asker_retired"
    case sourceClosed = "source_closed"
}

/// The `decision-reply` body: the addressee's answer, an inline reply to the
/// Decision's Message. A free answer's words are the Message content.
public struct DecisionReply: Codable, Sendable, Equatable {
    public let decisionID: String
    public let optionIndex: Int?

    public init(decisionID: String, optionIndex: Int?) {
        self.decisionID = decisionID
        self.optionIndex = optionIndex
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        decisionID = try container.decode(String.self, forKey: .decisionID)
        optionIndex = try container.decodeIfPresent(Int.self, forKey: .optionIndex)
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(decisionID, forKey: .decisionID)
        try container.encode(optionIndex, forKey: .optionIndex)
        try container.encode("answered", forKey: .outcome)
    }

    enum CodingKeys: String, CodingKey {
        case decisionID = "decisionId"
        case optionIndex
        case outcome
    }
}

/// Where an open Decision was asked, as the Inbox names it.
public enum DecisionSource: Decodable, Sendable, Equatable {
    case channel(chatID: String, name: String)
    case captain(chatID: String, name: String)
    case task(chatID: String, name: String, taskShortID: String)

    public var chatID: String {
        switch self {
        case let .channel(chatID, _), let .captain(chatID, _), let .task(chatID, _, _): chatID
        }
    }

    public var name: String {
        switch self {
        case let .channel(_, name), let .captain(_, name), let .task(_, name, _): name
        }
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        let chatID = try container.decode(String.self, forKey: .chatID)
        let name = try container.decode(String.self, forKey: .name)
        switch try container.decode(String.self, forKey: .kind) {
        case "channel": self = .channel(chatID: chatID, name: name)
        case "captain": self = .captain(chatID: chatID, name: name)
        case "task": self = .task(chatID: chatID, name: name, taskShortID: try container.decode(String.self, forKey: .taskShortID))
        case let other:
            throw DecodingError.dataCorruptedError(forKey: .kind, in: container, debugDescription: "Unknown source \(other)")
        }
    }

    enum CodingKeys: String, CodingKey {
        case chatID = "chatId"
        case kind
        case name
        case taskShortID = "taskShortId"
    }
}

/// One open Decision addressed to the viewer, with its Message and source.
public struct OpenDecision: Decodable, Identifiable, Sendable, Equatable {
    public let decision: Decision
    public let message: ChatMessage
    public let source: DecisionSource

    public var id: String { decision.id }

    public init(decision: Decision, message: ChatMessage, source: DecisionSource) {
        self.decision = decision
        self.message = message
        self.source = source
    }
}
