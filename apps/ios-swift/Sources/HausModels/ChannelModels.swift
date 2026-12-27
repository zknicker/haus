import Foundation

/// The one spelling rule channel and Project names share.
public enum HandleName {
    public static func isValid(_ name: String) -> Bool {
        name.wholeMatch(of: /[A-Za-z0-9][A-Za-z0-9_-]{0,31}/) != nil
    }

    /// A typed or pasted space becomes the dash the name needs.
    public static func typed(_ value: String) -> String {
        String(value.drop(while: \.isWhitespace)).replacing(/\s+/, with: "-")
    }
}

public struct ChannelMemberIDs: Equatable, Sendable {
    public var agentIDs: [String]
    public var userIDs: [String]

    public init(agentIDs: [String] = [], userIDs: [String] = []) {
        self.agentIDs = agentIDs
        self.userIDs = userIDs
    }

    public var isEmpty: Bool { agentIDs.isEmpty && userIDs.isEmpty }
}

public enum ChannelMember: Hashable, Sendable {
    case agent(String)
    case user(String)
}

extension ChannelMemberIDs {
    public init(_ members: [ChannelMember]) {
        self.init()
        for member in members {
            switch member {
            case .agent(let id): agentIDs.append(id)
            case .user(let id): userIDs.append(id)
            }
        }
    }
}

public struct ChannelCreateInput: Encodable, Equatable, Sendable {
    public let agentIDs: [String]
    public let name: String
    public let serverID: String
    public let userIDs: [String]

    public init?(name: String, serverID: String, members: ChannelMemberIDs) {
        guard HandleName.isValid(name) else { return nil }
        agentIDs = members.agentIDs
        self.name = name
        self.serverID = serverID
        userIDs = members.userIDs
    }

    enum CodingKeys: String, CodingKey {
        case agentIDs = "agentIds"
        case name
        case serverID = "serverId"
        case userIDs = "userIds"
    }
}

/// `created` is false when the name was already a channel; `chat` is then that channel, unchanged.
public struct ChannelCreateResult: Decodable, Sendable {
    public let chat: ChatSummary
    public let created: Bool
}

public struct ChannelRenameInput: Encodable, Equatable, Sendable {
    public let chatID: String
    public let name: String
    public let serverID: String

    public init?(chatID: String, name: String, serverID: String) {
        guard HandleName.isValid(name) else { return nil }
        self.chatID = chatID
        self.name = name
        self.serverID = serverID
    }

    enum CodingKeys: String, CodingKey {
        case chatID = "chatId"
        case name
        case serverID = "serverId"
    }
}

/// Joining is adding yourself.
public struct ChannelAddMembersInput: Encodable, Equatable, Sendable {
    public let agentIDs: [String]
    public let chatID: String
    public let serverID: String
    public let userIDs: [String]

    public init(chatID: String, serverID: String, members: ChannelMemberIDs) {
        agentIDs = members.agentIDs
        self.chatID = chatID
        self.serverID = serverID
        userIDs = members.userIDs
    }

    enum CodingKeys: String, CodingKey {
        case agentIDs = "agentIds"
        case chatID = "chatId"
        case serverID = "serverId"
        case userIDs = "userIds"
    }
}

/// Leaving is removing yourself.
public struct ChannelRemoveMemberInput: Encodable, Equatable, Sendable {
    public let chatID: String
    public let member: ChannelMember
    public let serverID: String

    public init(chatID: String, member: ChannelMember, serverID: String) {
        self.chatID = chatID
        self.member = member
        self.serverID = serverID
    }

    enum CodingKeys: String, CodingKey {
        case agentID = "agentId"
        case chatID = "chatId"
        case serverID = "serverId"
        case userID = "userId"
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(chatID, forKey: .chatID)
        try container.encode(serverID, forKey: .serverID)
        switch member {
        case .agent(let id): try container.encode(id, forKey: .agentID)
        case .user(let id): try container.encode(id, forKey: .userID)
        }
    }
}

public struct ChannelMutationResult: Decodable, Sendable {
    public let chat: ChatSummary
}

/// What archiving or restoring a channel answers.
public struct ChannelLifecycleReceipt: Decodable, Equatable, Sendable {
    public let archivedAt: Date?
    public let chatID: String
    public let serverID: String

    enum CodingKeys: String, CodingKey {
        case archivedAt
        case chatID = "chatId"
        case serverID = "serverId"
    }
}

public enum ChannelProcedures {
    public static let create = HausProcedure<ChannelCreateInput, ChannelCreateResult>.mutation("chat.createChannel")
    public static let rename = HausProcedure<ChannelRenameInput, ChannelMutationResult>.mutation("chat.renameChannel")
    public static let addMembers = HausProcedure<ChannelAddMembersInput, ChannelMutationResult>
        .mutation("chat.addChannelMembers")
    public static let removeMember = HausProcedure<ChannelRemoveMemberInput, ChannelMutationResult>
        .mutation("chat.removeChannelMember")
    public static let archive = HausProcedure<ChatScopeInput, ChannelLifecycleReceipt>.mutation("chat.archiveChannel")
    public static let restore = HausProcedure<ChatScopeInput, ChannelLifecycleReceipt>.mutation("chat.unarchiveChannel")
}
