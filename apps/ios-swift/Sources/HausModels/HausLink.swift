import Foundation

/// A `haus://` link into the app from outside it, such as a widget row. It
/// names its Server, so the app can switch Servers before it routes.
public enum HausLink: Hashable, Sendable {
    /// A Task's chat.
    case task(serverID: String, taskID: String)
    /// The Tasks tab.
    case tasks(serverID: String)
    /// The Inbox: the open Decisions.
    case inbox(serverID: String)
    /// One open Decision in the Inbox.
    case decision(serverID: String, decisionID: String)

    static let scheme = "haus"
    static let host = "servers"

    public var serverID: String {
        switch self {
        case let .task(serverID, _), let .tasks(serverID), let .inbox(serverID), let .decision(serverID, _): serverID
        }
    }

    /// `haus://servers/<serverId>/tasks[/<taskId>]` or
    /// `haus://servers/<serverId>/decisions[/<decisionId>]`.
    public var url: URL {
        var components = URLComponents()
        components.scheme = Self.scheme
        components.host = Self.host
        components.path = "/" + pathSegments.joined(separator: "/")
        guard let url = components.url else {
            preconditionFailure("A Haus link always forms a URL")
        }
        return url
    }

    public init?(url: URL) {
        guard url.scheme == Self.scheme, url.host() == Self.host else { return nil }
        let segments = url.pathComponents.filter { $0 != "/" }
        switch (segments.count, segments.count > 1 ? segments[1] : "") {
        case (2, "tasks"): self = .tasks(serverID: segments[0])
        case (3, "tasks"): self = .task(serverID: segments[0], taskID: segments[2])
        case (2, "decisions"): self = .inbox(serverID: segments[0])
        case (3, "decisions"): self = .decision(serverID: segments[0], decisionID: segments[2])
        default: return nil
        }
    }

    private var pathSegments: [String] {
        switch self {
        case let .task(serverID, taskID): [serverID, "tasks", taskID]
        case let .tasks(serverID): [serverID, "tasks"]
        case let .inbox(serverID): [serverID, "decisions"]
        case let .decision(serverID, decisionID): [serverID, "decisions", decisionID]
        }
    }
}
