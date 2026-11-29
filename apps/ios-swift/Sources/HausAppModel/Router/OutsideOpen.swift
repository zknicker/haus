import HausModels

/// Something outside the app asking it to open a place: a tapped
/// notification, or a `haus://` link such as a widget row.
public enum OutsideOpen: Equatable, Sendable {
    case push(HausPush)
    case link(HausLink)

    public var serverID: String {
        switch self {
        case let .push(push): push.serverID
        case let .link(link): link.serverID
        }
    }

    /// Where it lands, by the push route table or the link's own place.
    func request(captainOf: (String) -> String?) -> RouterRequest {
        switch self {
        case let .push(push):
            PushRouteTable.request(for: push, captainOf: captainOf)
        case let .link(.task(_, taskID)):
            .open(.task(taskID: taskID))
        case .link(.tasks):
            .root(.tasks)
        }
    }

    /// What to tell the person when its Server is no longer theirs.
    var lostServerNotice: String {
        switch self {
        case .push: "That notification is from a Server you're no longer in."
        case .link: "That link is for a Server you're no longer in."
        }
    }
}
