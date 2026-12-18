import Foundation

package enum IssueStatus: String, CaseIterable, Sendable, Codable {
    case backlog, todo, inProgress = "in_progress", done, canceled

    package var title: String {
        switch self {
        case .backlog: "Backlog"
        case .todo: "Todo"
        case .inProgress: "In progress"
        case .done: "Done"
        case .canceled: "Canceled"
        }
    }
}

package enum IssueAssignee: Hashable, Sendable, Codable {
    case user(String), captain(String), task(String)

    private enum Keys: String, CodingKey { case kind, userId, agentId, taskId }

    package init(from decoder: any Decoder) throws {
        let box = try decoder.container(keyedBy: Keys.self)
        switch try box.decode(String.self, forKey: .kind) {
        case "user": self = .user(try box.decode(String.self, forKey: .userId))
        case "captain": self = .captain(try box.decode(String.self, forKey: .agentId))
        case "task": self = .task(try box.decode(String.self, forKey: .taskId))
        case let kind:
            throw DecodingError.dataCorruptedError(forKey: .kind, in: box, debugDescription: "Unknown assignee \(kind)")
        }
    }

    package func encode(to encoder: any Encoder) throws {
        var box = encoder.container(keyedBy: Keys.self)
        switch self {
        case .user(let id): try box.encode("user", forKey: .kind); try box.encode(id, forKey: .userId)
        case .captain(let id): try box.encode("captain", forKey: .kind); try box.encode(id, forKey: .agentId)
        case .task(let id): try box.encode("task", forKey: .kind); try box.encode(id, forKey: .taskId)
        }
    }
}

package struct IssueCard: Sendable, Equatable, Identifiable, Decodable {
    package let id, code, title, projectID: String
    package let status: IssueStatus
    package let assignee: IssueAssignee?
    package let taskIDs: [String]
    package let version: Int

    private struct State: Decodable { let id: IssueStatus }
    private enum Keys: String, CodingKey { case id, code, title, projectId, state, assignee, taskIds, version }

    package init(from decoder: any Decoder) throws {
        let box = try decoder.container(keyedBy: Keys.self)
        id = try box.decode(String.self, forKey: .id)
        code = try box.decode(String.self, forKey: .code)
        title = try box.decode(String.self, forKey: .title)
        projectID = try box.decode(String.self, forKey: .projectId)
        status = try box.decode(State.self, forKey: .state).id
        assignee = try box.decodeIfPresent(IssueAssignee.self, forKey: .assignee)
        taskIDs = try box.decode([String].self, forKey: .taskIds)
        version = try box.decode(Int.self, forKey: .version)
    }
}

package struct IssueOption: Sendable, Equatable {
    package let assignee: IssueAssignee
    package let name: String
}

package struct IssueTaskOption: Sendable, Equatable {
    package let id, title, shortID: String
}

/// One `issue.update` field. Assigning nobody sends an explicit null.
enum IssueChange: Sendable {
    case assignee(IssueAssignee?), status(IssueStatus)
}

struct IssueUpdateInput: Encodable, Sendable {
    let expectedVersion: Int
    let issueID, serverID: String
    let change: IssueChange

    private enum Keys: String, CodingKey { case expectedVersion, issueId, serverId, patch }
    private enum Patch: String, CodingKey { case assignee, state }

    func encode(to encoder: any Encoder) throws {
        var box = encoder.container(keyedBy: Keys.self)
        try box.encode(expectedVersion, forKey: .expectedVersion)
        try box.encode(issueID, forKey: .issueId)
        try box.encode(serverID, forKey: .serverId)
        var patch = box.nestedContainer(keyedBy: Patch.self, forKey: .patch)
        switch change {
        case .assignee(let assignee?): try patch.encode(assignee, forKey: .assignee)
        case .assignee(nil): try patch.encodeNil(forKey: .assignee)
        case .status(let status): try patch.encode(status, forKey: .state)
        }
    }
}

struct IssueLinkInput: Encodable, Sendable {
    let expectedVersion: Int
    let issueID, serverID, taskID: String

    private enum CodingKeys: String, CodingKey {
        case expectedVersion, issueID = "issueId", serverID = "serverId", taskID = "taskId"
    }
}

struct IssueResult: Decodable, Sendable { let issue: IssueCard }
