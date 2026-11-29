import Foundation

/// A `haus://` link into the app from outside it, such as a widget row. It
/// names its Server, so the app can switch Servers before it routes.
public enum HausLink: Hashable, Sendable {
    /// A Task's chat.
    case task(serverID: String, taskID: String)
    /// The Tasks tab.
    case tasks(serverID: String)

    static let scheme = "haus"
    static let host = "servers"

    public var serverID: String {
        switch self {
        case let .task(serverID, _), let .tasks(serverID): serverID
        }
    }

    /// `haus://servers/<serverId>/tasks[/<taskId>]`.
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
        switch segments.count {
        case 2 where segments[1] == "tasks":
            self = .tasks(serverID: segments[0])
        case 3 where segments[1] == "tasks":
            self = .task(serverID: segments[0], taskID: segments[2])
        default:
            return nil
        }
    }

    private var pathSegments: [String] {
        switch self {
        case let .task(serverID, taskID): [serverID, "tasks", taskID]
        case let .tasks(serverID): [serverID, "tasks"]
        }
    }
}
