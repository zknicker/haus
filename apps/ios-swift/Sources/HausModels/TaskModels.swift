import Foundation

public enum TaskActor: Codable, Hashable, Sendable {
    case user(userID: String)
    case agent(agentID: String)

    public var userID: String? {
        if case .user(let userID) = self { userID } else { nil }
    }

    public var agentID: String? {
        if case .agent(let agentID) = self { agentID } else { nil }
    }

    enum CodingKeys: String, CodingKey {
        case agentID = "agentId"
        case kind
        case userID = "userId"
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        switch try container.decode(String.self, forKey: .kind) {
        case "user":
            self = .user(userID: try container.decode(String.self, forKey: .userID))
        case "agent":
            self = .agent(agentID: try container.decode(String.self, forKey: .agentID))
        case let kind:
            throw DecodingError.dataCorruptedError(
                forKey: .kind,
                in: container,
                debugDescription: "Unknown Task actor kind \(kind)"
            )
        }
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        switch self {
        case .user(let userID):
            try container.encode("user", forKey: .kind)
            try container.encode(userID, forKey: .userID)
        case .agent(let agentID):
            try container.encode("agent", forKey: .kind)
            try container.encode(agentID, forKey: .agentID)
        }
    }
}

/// Capy's thread status, derived from the Task's session: a turn
/// is running, it waits on a person or an offline Machine, its last turn
/// settled, or its last turn failed.
public enum TaskActivity: String, Codable, Hashable, Sendable {
    case working
    case waiting
    case idle
    case failed
}

/// What a Task row says about its session's activity.
public enum TaskActivityStatus: Hashable, Sendable, CaseIterable {
    case working
    case waiting
    case failed
    case idle

    /// The order every Task list groups by: working, waiting, failed, and idle.
    public static let listOrder: [TaskActivityStatus] = [.working, .waiting, .failed, .idle]

    public init(activity: TaskActivity) {
        self = switch activity {
        case .working: .working
        case .waiting: .waiting
        case .idle: .idle
        case .failed: .failed
        }
    }

    public var label: String {
        switch self {
        case .working: "Working"
        case .waiting: "Waiting"
        case .failed: "Failed"
        case .idle: "Idle"
        }
    }
}

/// A Task: one agent session with its own chat. It is active or
/// archived and carries no backlog fields; Issues hold those.
public struct TaskRecord: Decodable, Identifiable, Hashable, Sendable {
    public let id: String
    /// 8 lowercase Crockford base32 characters that name the Task in URLs,
    /// branches, and the CLI.
    public let shortID: String
    public let title: String
    public let titleCustom: Bool
    public let activity: TaskActivity
    /// The reader follows the Task, which puts it in My tasks.
    public private(set) var followed: Bool
    public let archivedAt: Date?
    public let agentID: String?
    public let captainID: String?
    public let chatID: String?
    public let computerID: String?
    public let model: String?
    public let origin: TaskOrigin?
    /// The Task whose agent started this one.
    public let parentTask: TaskParent?
    public let projectID: String
    public let serverID: String
    public let version: Int
    public let createdAt: Date
    public let updatedAt: Date
    public let createdBy: TaskActor
    public let description: String
    /// What a list read says of the Task's pull requests; no other read carries it.
    public private(set) var pullStatuses: [TaskPullStatus]?

    public init(
        id: String,
        shortID: String,
        title: String,
        titleCustom: Bool = false,
        activity: TaskActivity = .idle,
        followed: Bool = false,
        archivedAt: Date? = nil,
        agentID: String? = nil,
        captainID: String? = nil,
        chatID: String? = nil,
        computerID: String? = nil,
        model: String? = nil,
        origin: TaskOrigin? = nil,
        parentTask: TaskParent? = nil,
        projectID: String,
        serverID: String,
        version: Int,
        createdAt: Date,
        updatedAt: Date,
        createdBy: TaskActor,
        description: String = "",
        pullStatuses: [TaskPullStatus]? = nil
    ) {
        self.id = id
        self.shortID = shortID
        self.title = title
        self.titleCustom = titleCustom
        self.activity = activity
        self.followed = followed
        self.archivedAt = archivedAt
        self.agentID = agentID
        self.captainID = captainID
        self.chatID = chatID
        self.computerID = computerID
        self.model = model
        self.origin = origin
        self.parentTask = parentTask
        self.projectID = projectID
        self.serverID = serverID
        self.version = version
        self.createdAt = createdAt
        self.updatedAt = updatedAt
        self.createdBy = createdBy
        self.description = description
        self.pullStatuses = pullStatuses
    }

    public var isArchived: Bool { archivedAt != nil }

    public func replacing(followed: Bool) -> TaskRecord {
        var next = self
        next.followed = followed
        return next
    }

    /// This record over the `held` list row it replaces: a write's answer
    /// carries no pull requests, so the row keeps the ones it read.
    public func keepingPullStatuses(of held: TaskRecord) -> TaskRecord {
        var next = self
        next.pullStatuses = pullStatuses ?? held.pullStatuses
        return next
    }

    /// The web App's `orderTasksForPage`: newest first by when each started,
    /// or for archived Tasks when each was archived.
    public static func pageOrdered(_ tasks: [TaskRecord]) -> [TaskRecord] {
        tasks.sorted { left, right in
            let leftAt = left.archivedAt ?? left.createdAt
            let rightAt = right.archivedAt ?? right.createdAt
            return leftAt == rightAt ? left.shortID < right.shortID : leftAt > rightAt
        }
    }

    public var status: TaskActivityStatus {
        TaskActivityStatus(activity: activity)
    }

    enum CodingKeys: String, CodingKey {
        case id
        case shortID = "shortId"
        case title
        case titleCustom
        case activity
        case followed
        case archivedAt
        case agentID = "agentId"
        case captainID = "captainId"
        case chatID = "chatId"
        case computerID = "computerId"
        case model
        case origin
        case parentTask
        case projectID = "projectId"
        case serverID = "serverId"
        case version
        case createdAt
        case updatedAt
        case createdBy
        case description
        case pullStatuses
    }
}

/// The Task whose agent started another one.
public struct TaskParent: Codable, Hashable, Sendable {
    public let id: String
    public let title: String
    /// Where the origin message sits in this Task's chat; nil when it is not there.
    public let originSequence: Int?

    public init(id: String, title: String, originSequence: Int? = nil) {
        self.id = id
        self.title = title
        self.originSequence = originSequence
    }
}

/// One Task reference in a message's content, resolved when it was written:
/// an explicit `task://<taskId>` link. `text` is the exact matched substring,
/// and the content itself never changes.
public struct TaskLink: Codable, Hashable, Sendable {
    public let shortID: String
    public let taskID: String
    public let text: String

    public init(shortID: String, taskID: String, text: String) {
        self.shortID = shortID
        self.taskID = taskID
        self.text = text
    }

    enum CodingKeys: String, CodingKey {
        case shortID = "shortId"
        case taskID = "taskId"
        case text
    }
}
