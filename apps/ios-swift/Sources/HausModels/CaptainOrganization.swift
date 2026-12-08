/// Which Captains the viewer keeps pinned as tiles (`agent.pins`). Every
/// Captain is pinned until the viewer unpins it, so the Server sends only the
/// unpins.
public struct AgentPins: Codable, Equatable, Sendable {
    public let unpinnedAgentIDs: [String]

    public init(unpinnedAgentIDs: [String]) {
        self.unpinnedAgentIDs = unpinnedAgentIDs
    }

    public func isPinned(_ agentID: String) -> Bool {
        !unpinnedAgentIDs.contains(agentID)
    }

    /// The pins after one `agent.setPinned`, for the optimistic write.
    public func setting(_ agentID: String, pinned: Bool) -> AgentPins {
        let others = unpinnedAgentIDs.filter { $0 != agentID }
        return AgentPins(unpinnedAgentIDs: pinned ? others : others + [agentID])
    }

    enum CodingKeys: String, CodingKey {
        case unpinnedAgentIDs = "unpinnedAgentIds"
    }
}

/// One of the viewer's own Captain folders. A Captain sits in at most one of
/// the viewer's folders; a pinned Captain stays a tile wherever it is filed.
public struct CaptainFolder: Codable, Identifiable, Equatable, Sendable {
    public let agentIDs: [String]
    public let id: String
    public let name: String

    public init(agentIDs: [String], id: String, name: String) {
        self.agentIDs = agentIDs
        self.id = id
        self.name = name
    }

    enum CodingKeys: String, CodingKey {
        case agentIDs = "agentIds"
        case id
        case name
    }
}

/// The viewer's folders in creation order. Every `captainFolder` procedure
/// answers with the whole list.
public struct CaptainFolders: Codable, Equatable, Sendable {
    public let folders: [CaptainFolder]

    public init(folders: [CaptainFolder]) {
        self.folders = folders
    }

    /// The folder a Captain is filed in, if any.
    public func folder(of agentID: String) -> CaptainFolder? {
        folders.first { $0.agentIDs.contains(agentID) }
    }
}

public struct SetAgentPinnedInput: Encodable, Equatable, Sendable {
    public let agentID: String
    public let pinned: Bool
    public let serverID: String

    public init(agentID: String, pinned: Bool, serverID: String) {
        self.agentID = agentID
        self.pinned = pinned
        self.serverID = serverID
    }

    enum CodingKeys: String, CodingKey {
        case agentID = "agentId"
        case pinned
        case serverID = "serverId"
    }
}

/// `captainFolder.create`: a new last folder, optionally filing one Captain in it.
public struct CreateCaptainFolderInput: Encodable, Equatable, Sendable {
    public let agentID: String?
    public let name: String
    public let serverID: String

    public init(agentID: String?, name: String, serverID: String) {
        self.agentID = agentID
        self.name = name
        self.serverID = serverID
    }

    enum CodingKeys: String, CodingKey {
        case agentID = "agentId"
        case name
        case serverID = "serverId"
    }
}

public struct RenameCaptainFolderInput: Encodable, Equatable, Sendable {
    public let folderID: String
    public let name: String
    public let serverID: String

    public init(folderID: String, name: String, serverID: String) {
        self.folderID = folderID
        self.name = name
        self.serverID = serverID
    }

    enum CodingKeys: String, CodingKey {
        case folderID = "folderId"
        case name
        case serverID = "serverId"
    }
}

/// `captainFolder.delete`: its Captains go back to being unfiled.
public struct DeleteCaptainFolderInput: Encodable, Equatable, Sendable {
    public let folderID: String
    public let serverID: String

    public init(folderID: String, serverID: String) {
        self.folderID = folderID
        self.serverID = serverID
    }

    enum CodingKeys: String, CodingKey {
        case folderID = "folderId"
        case serverID = "serverId"
    }
}

/// `captainFolder.move`: files one Captain in a folder, or takes it out with nil.
public struct MoveCaptainInput: Encodable, Equatable, Sendable {
    public let agentID: String
    public let folderID: String?
    public let serverID: String

    public init(agentID: String, folderID: String?, serverID: String) {
        self.agentID = agentID
        self.folderID = folderID
        self.serverID = serverID
    }

    enum CodingKeys: String, CodingKey {
        case agentID = "agentId"
        case folderID = "folderId"
        case serverID = "serverId"
    }

    public func encode(to encoder: any Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(agentID, forKey: .agentID)
        try container.encode(folderID, forKey: .folderID)
        try container.encode(serverID, forKey: .serverID)
    }
}

public enum CaptainOrganizationProcedures {
    public static let pins = HausProcedure<ServerScopeInput, AgentPins>.query("agent.pins")
    public static let setPinned = HausProcedure<SetAgentPinnedInput, AgentPins>.mutation("agent.setPinned")
    public static let folders = HausProcedure<ServerScopeInput, CaptainFolders>.query("captainFolder.list")
    public static let createFolder = HausProcedure<CreateCaptainFolderInput, CaptainFolders>
        .mutation("captainFolder.create")
    public static let renameFolder = HausProcedure<RenameCaptainFolderInput, CaptainFolders>
        .mutation("captainFolder.rename")
    public static let deleteFolder = HausProcedure<DeleteCaptainFolderInput, CaptainFolders>
        .mutation("captainFolder.delete")
    public static let moveCaptain = HausProcedure<MoveCaptainInput, CaptainFolders>.mutation("captainFolder.move")
}
