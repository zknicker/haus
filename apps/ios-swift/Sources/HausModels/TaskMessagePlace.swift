import Foundation

/// Where a message that references a Task lives, named without a second read.
public struct TaskMessagePlace: Codable, Hashable, Sendable {
    public enum ChatKind: String, Codable, Sendable {
        case channel
        case dm
        case captain
        case task
    }

    public let chatID: String
    public let chatKind: ChatKind
    /// The channel's name, or for a Task's chat its Project's name. Nil for a DM,
    /// which a context label never names by its peer, and for a Captain chat,
    /// which has no name of its own.
    public let chatName: String?

    public init(chatID: String, chatKind: ChatKind, chatName: String?) {
        self.chatID = chatID
        self.chatKind = chatKind
        self.chatName = chatName
    }

    public var label: String {
        guard let chatName else { return "DM" }
        return chatKind == .channel ? "#\(chatName)" : chatName
    }

    enum CodingKeys: String, CodingKey {
        case chatID = "chatId"
        case chatKind
        case chatName
    }
}
