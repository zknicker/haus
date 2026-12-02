import HausModels
import Observation

/// The push route table (specs/ios-app.md): where each payload's tap lands.
public enum PushRouteTable {
    /// A message push for an open Decision the app holds opens that Decision
    /// in the Inbox; any other lands on its message in the conversation, where
    /// a Decision shows as its card.
    public static func request(for push: HausPush, lookups: PushRouteLookups = PushRouteLookups()) -> RouterRequest {
        switch push {
        case let .message(message):
            if let decisionID = lookups.decisionOf(message.messageID) {
                .open(.decision(decisionID: decisionID))
            } else {
                .open(route(for: message, captainOf: lookups.captainOf))
            }
        case .issue:
            .root(.home)
        }
    }

    static func route(for message: PushNotificationPayload, captainOf: (String) -> String?) -> HausRoute {
        switch message.route {
        case let .task(taskID, _):
            return .task(taskID: taskID, messageID: message.messageID)
        case let .chat(chatID):
            switch message.conversationKind {
            case .captain:
                guard let agentID = captainOf(chatID) else { return .dm(chatID: chatID, messageID: message.messageID) }
                return .captain(agentID: agentID, messageID: message.messageID)
            case .dm:
                return .dm(chatID: chatID, messageID: message.messageID)
            case .channel, nil:
                return .channel(chatID: chatID, messageID: message.messageID)
            }
        }
    }
}

/// A tapped notification or an opened `haus://` link on its way to the
/// router. A cold-launch tap waits until the router mounts; a tap for another
/// Server waits for the switch; the tap is consumed only once it routes, or
/// dropped when the person no longer belongs to its Server.
@MainActor
@Observable
public final class PushTaps {
    public private(set) var pending: OutsideOpen?
    public private(set) var isMounted = false
    /// Why the last tap went nowhere.
    public private(set) var notice: String?

    public init() {}

    public func receive(_ push: HausPush) {
        pending = .push(push)
    }

    public func receive(_ link: HausLink) {
        pending = .link(link)
    }

    public func mount() {
        isMounted = true
    }

    public func unmount() {
        isMounted = false
    }

    public func clearNotice() {
        notice = nil
    }

    /// Sign-out: a waiting tap belongs to the account that is leaving.
    public func discard() {
        pending = nil
        notice = nil
    }

    /// Routes the pending tap if it can, and says what is left to do.
    public func route(
        into router: HausRouter,
        activeServerID: String?,
        memberServerIDs: [String],
        lookups: PushRouteLookups = PushRouteLookups()
    ) -> PushTapOutcome {
        guard isMounted, let open = pending else { return .idle }
        if open.serverID == activeServerID {
            router.apply(open.request(lookups), from: .outside)
            pending = nil
            return .routed
        }
        guard memberServerIDs.contains(open.serverID) else {
            pending = nil
            notice = open.lostServerNotice
            return .dropped
        }
        return .needsSwitch(open.serverID)
    }
}

public enum PushTapOutcome: Equatable, Sendable {
    case idle
    case routed
    case dropped
    /// Switch to this Server, then route again.
    case needsSwitch(String)
}
