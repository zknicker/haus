import Foundation

/// One repo a Task has open on its Machine. `branch` is nil on a detached
/// commit, or while the Machine has not reported one.
public struct TaskCheckout: Decodable, Hashable, Sendable {
    public let branch: String?
    public let repo: String

    public init(branch: String?, repo: String) {
        self.branch = branch
        self.repo = repo
    }

    enum CodingKeys: String, CodingKey {
        case branch
        case repo
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        branch = try container.decode(String?.self, forKey: .branch)
        repo = try container.decode(String.self, forKey: .repo)
    }
}

/// `taskCheckout.list`: every repo the Task has open.
public struct TaskCheckouts: Decodable, Equatable, Sendable {
    public let checkouts: [TaskCheckout]

    public init(checkouts: [TaskCheckout]) {
        self.checkouts = checkouts
    }
}

/// `taskCheckout.onChanged`: a Task opened, closed or switched a checkout.
public struct TaskCheckoutsChangedEvent: Decodable, Equatable, Sendable {
    public let serverID: String
    public let taskID: String

    public init(serverID: String, taskID: String) {
        self.serverID = serverID
        self.taskID = taskID
    }

    enum CodingKeys: String, CodingKey {
        case serverID = "serverId"
        case taskID = "taskId"
    }
}
