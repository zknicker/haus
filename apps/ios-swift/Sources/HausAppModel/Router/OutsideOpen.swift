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
    func request(_ lookups: PushRouteLookups) -> RouterRequest {
        switch self {
        case let .push(push):
            PushRouteTable.request(for: push, lookups: lookups)
        case let .link(.task(_, taskID)):
            .open(.task(taskID: taskID))
        case .link(.tasks):
            .root(.tasks)
        case .link(.inbox):
            .open(.inbox)
        case let .link(.decision(_, decisionID)):
            .open(.decision(decisionID: decisionID))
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

/// What the app knows that a push's route depends on.
public struct PushRouteLookups {
    /// The Captain whose chat a Chat id is, once the Chat list knows it.
    let captainOf: (String) -> String?
    /// The open Decision a message id carries, once the Inbox holds it.
    let decisionOf: (String) -> String?

    public init(
        captainOf: @escaping (String) -> String? = { _ in nil },
        decisionOf: @escaping (String) -> String? = { _ in nil }
    ) {
        self.captainOf = captainOf
        self.decisionOf = decisionOf
    }
}
