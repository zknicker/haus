import Foundation

/// An answer is one option or the person's own words, never both.
public enum DecisionAnswer: Encodable, Sendable, Equatable {
    case option(Int)
    case text(String)

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        switch self {
        case let .option(index):
            try container.encode("option", forKey: .kind)
            try container.encode(index, forKey: .optionIndex)
        case let .text(text):
            try container.encode("text", forKey: .kind)
            try container.encode(text, forKey: .text)
        }
    }

    enum CodingKeys: String, CodingKey {
        case kind, optionIndex, text
    }
}

public struct DecisionAnswerInput: Encodable, Sendable, Equatable {
    public let serverID: String
    public let decisionID: String
    /// Replaying a nonce returns the first answer's receipt.
    public let nonce: String
    public let answer: DecisionAnswer

    public init(serverID: String, decisionID: String, nonce: String, answer: DecisionAnswer) {
        self.serverID = serverID
        self.decisionID = decisionID
        self.nonce = nonce
        self.answer = answer
    }

    enum CodingKeys: String, CodingKey {
        case serverID = "serverId"
        case decisionID = "decisionId"
        case nonce
        case answer
    }
}

/// `decision.onChanged`: a Decision opened or closed. The app reads the card
/// and the Inbox again; the event itself patches nothing.
public struct DecisionChangedEvent: Decodable, Sendable, Equatable {
    public enum Change: String, Decodable, Sendable {
        case opened
        case closed
    }

    public let serverID: String
    public let chatID: String
    public let messageID: String
    public let decisionID: String
    public let addresseeUserID: String
    public let change: Change

    public init(serverID: String, chatID: String, messageID: String, decisionID: String, addresseeUserID: String, change: Change) {
        self.serverID = serverID
        self.chatID = chatID
        self.messageID = messageID
        self.decisionID = decisionID
        self.addresseeUserID = addresseeUserID
        self.change = change
    }

    enum CodingKeys: String, CodingKey {
        case serverID = "serverId"
        case chatID = "chatId"
        case messageID = "messageId"
        case decisionID = "decisionId"
        case addresseeUserID = "addresseeUserId"
        case change
    }
}

public enum DecisionProcedures {
    public static let listOpen = HausProcedure<ServerScopeInput, [OpenDecision]>.query("decision.listOpen")
    public static let answer = HausProcedure<DecisionAnswerInput, SendReceipt>.mutation("decision.answer")
}
