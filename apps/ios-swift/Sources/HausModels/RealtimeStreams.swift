import Foundation

/// The iPhone's realtime subscriptions. Each runs, ends, and restarts on its
/// own: one stream failing never touches its siblings.
public enum RealtimeStream: String, CaseIterable, Hashable, Sendable {
    case messageCreated = "chat.onMessageCreated"
    case messageReactionUpdated = "chat.onMessageReactionUpdated"
    case chatRead = "chat.onRead"
    case chatLifecycle = "chat.onLifecycle"
    case claimChanged = "claim.onChanged"
    /// A Decision opened or closed: its card and the Inbox read again.
    case decisionChanged = "decision.onChanged"
    case taskCreated = "task.onCreated"
    case taskUpdated = "task.onUpdated"
    case taskFollowUpdated = "task.onFollowUpdated"
    /// A Task opened, closed or switched a checkout on its Machine.
    case taskCheckoutsChanged = "taskCheckout.onChanged"
    case agentLifecycle = "agent.onLifecycle"
    case agentActivity = "agent.onActivity"
    /// Attachment, inventory, or update progress. A Computer attaching is
    /// what turns its Agents' presence back on after a Server restart, and no
    /// lifecycle event says so.
    case computerUpdated = "computer.onUpdated"
    /// The membership sentinel: departures and Server deletion publish
    /// `server.updated`, so this stream ends with `membership_lost` for
    /// whoever just lost access.
    case serverUpdated = "server.onUpdated"
    case projectUpdated = "project.onUpdated"
    case agentUpdated = "agent.onUpdated"
    case agentExecutionJournal = "agent.onExecutionJournal"
    case artifactUpdated = "artifact.onUpdated"
    case modelConnectionsUpdated = "modelConnections.onUpdated"

    public static let liveSession = allCases.filter(\.joinsLiveSession)

    public var path: String { rawValue }

    public var joinsLiveSession: Bool {
        switch self {
        case .agentUpdated, .agentExecutionJournal, .modelConnectionsUpdated:
            false
        case .messageCreated, .messageReactionUpdated, .chatRead, .chatLifecycle,
             .claimChanged, .decisionChanged, .taskCreated, .taskUpdated, .taskFollowUpdated,
             .taskCheckoutsChanged, .agentLifecycle,
             .agentActivity, .computerUpdated, .serverUpdated, .projectUpdated, .artifactUpdated:
            true
        }
    }

    /// Whether this stream's outage is the Server's: the connection indicator
    /// follows these. Activity and the annotation streams are decoration on
    /// top of messages and presence.
    public var reportsOutage: Bool {
        self == .messageCreated || self == .agentLifecycle
    }

    /// The projections this stream keeps fresh, and so the ones its starts
    /// reconcile (only those the iPhone has loaded).
    public var ownedProjections: Set<RealtimeProjection> {
        switch self {
        case .messageCreated, .chatRead:
            [.openTranscripts, .chatList, .unreadTasks]
        case .messageReactionUpdated:
            [.openTranscripts, .chatList]
        case .claimChanged:
            [.openTranscripts, .chatList]
        case .decisionChanged:
            [.openTranscripts, .openDecisions]
        case .chatLifecycle:
            [.chatList]
        case .taskCreated, .taskUpdated:
            [.taskDetails, .unreadTasks]
        case .taskFollowUpdated:
            [.unreadTasks]
        case .taskCheckoutsChanged:
            [.taskCheckouts]
        case .agentLifecycle:
            [.agentAvailability]
        case .agentActivity:
            [.agentActivity]
        case .computerUpdated:
            // A Computer attaching or detaching moves every Agent it runs.
            [.agentAvailability, .agentActivity, .computers]
        case .serverUpdated:
            [.serverList]
        case .projectUpdated:
            [.projects]
        case .artifactUpdated:
            [.driveListings, .driveFiles]
        case .agentUpdated, .agentExecutionJournal, .modelConnectionsUpdated:
            []
        }
    }

    /// Whether every start tail-reads each loaded list: the message stream's
    /// own cheap path for a message committed before it subscribed.
    public var tailsLoadedListsOnStart: Bool { self == .messageCreated }

    /// What one successful start reconciles. Recovery is anchored to the
    /// subscription start, so every start reconciles, the first included. The
    /// message stream's first start leaves the bulk transcript reload to its
    /// tail reads and to the annotation streams starting beside it; a restart
    public func startReconciliation(isRestart: Bool) -> Set<RealtimeProjection> {
        guard self == .messageCreated, !isRestart else { return ownedProjections }
        return ownedProjections.subtracting([.openTranscripts])
    }
}

/// A Store projection a stream start reconciles.
public enum RealtimeProjection: Hashable, Sendable, CaseIterable {
    /// Every open transcript list's loaded pages, in bulk (never per entity).
    case openTranscripts
    case chatList
    /// `server.list`: the active Server's name and the viewer's Servers.
    case serverList
    case taskDetails
    /// Every held `taskCheckout.list`.
    case taskCheckouts
    case unreadTasks
    /// `decision.listOpen`, once loaded.
    case openDecisions
    case agentAvailability
    case agentActivity
    /// `computer.list`.
    case computers
    /// `project.list`, once loaded.
    case projects
    /// Every held Drive listing: the browsed folder and each place's recent files.
    case driveListings
    /// Every file preview opened (`artifact.byPath`).
    case driveFiles
}

/// Why the Server refused or ended a stream (`hausRefusal` in the tRPC error data).
public enum RealtimeRefusal: String, Sendable, Equatable {
    case membershipLost = "membership_lost"
    case roleRequired = "role_required"
    /// `NOT_FOUND`: a per-Chat stream named a Chat the Server no longer has.
    case chatMissing = "chat_missing"

    public static let dataKey = "hausRefusal"
}

/// What a per-Chat stream (`chat.onEngagement`, `chat.onThought`) does after
/// it ends.
public enum ChatStreamDecision: Sendable, Equatable {
    /// Restart this stream with backoff while its Chat stays open.
    case restart
    /// `chat_missing`: the Chat is gone. Purge it, as `chat.onLifecycle`
    /// `deleted` does, and stop every stream of that Chat.
    case chatMissing
}

extension RealtimeStreamEnd {
    public var chatStreamDecision: ChatStreamDecision {
        self == .refused(.chatMissing) ? .chatMissing : .restart
    }
}

extension ChatRealtimeEvent {
    /// The `chat.onLifecycle` `deleted` event a `chat_missing` refusal stands
    /// for: the Store applies it through the same path as a live deletion, so
    /// the Chat is purged and the Chat list is read again.
    public static func chatMissing(serverID: String, chatID: String) -> ChatRealtimeEvent {
        .lifecycle(ChatLifecycleEvent(serverID: serverID, chatID: chatID, action: .deleted))
    }
}

/// How one stream ended.
public enum RealtimeStreamEnd: Sendable, Equatable {
    /// The Server completed the stream normally.
    case completed
    /// The session token expired or was rejected.
    case unauthorized
    case refused(RealtimeRefusal)
    /// Anything else, including `FORBIDDEN` or `NOT_FOUND` with no refusal.
    case failed
}

/// What the Store does after a stream ends.
public enum RealtimeStreamDecision: Sendable, Equatable {
    /// Restart this stream alone after `delay`, refreshing the session token
    /// first when the Server rejected it.
    case restart(after: Duration, reauthenticate: Bool)
    /// `role_required`: stop this one stream and clear nothing.
    case stop
    /// `membership_lost`: final for every stream of the Server; clear it.
    case membershipLost
}

/// Per-stream restart state: capped exponential backoff (1 s → 30 s), reset
/// once a stream has stayed connected long enough.
public struct RealtimeStreamRestarts: Sendable, Equatable {
    public static let maximumDelay = Duration.seconds(30)
    /// A stream that stayed up this long earned a fresh backoff.
    public static let stableInterval: TimeInterval = 30

    private var attempts: [RealtimeStream: Int] = [:]
    private var connectedAt: [RealtimeStream: Date] = [:]
    private var hasConnected: Set<RealtimeStream> = []
    private var ended: Set<RealtimeStream> = []

    public init() {}

    /// Whether every stream is running (none waiting to restart or stopped).
    public var allRunning: Bool { ended.isEmpty }

    /// Records a connect. Returns whether this is a restart (any connect after
    /// the stream's first), which widens what the message stream reconciles.
    public mutating func connected(_ stream: RealtimeStream, at now: Date) -> Bool {
        connectedAt[stream] = now
        ended.remove(stream)
        return !hasConnected.insert(stream).inserted
    }

    /// Records an end and decides what happens to this stream alone.
    public mutating func ended(_ stream: RealtimeStream, by end: RealtimeStreamEnd, at now: Date) -> RealtimeStreamDecision {
        ended.insert(stream)
        switch end {
        case .refused(.membershipLost):
            return .membershipLost
        case .refused(.roleRequired):
            return .stop
        // Only per-Chat streams raise `chat_missing`; on a Server-wide one it is transient.
        case .completed, .failed, .unauthorized, .refused(.chatMissing):
            if let since = connectedAt.removeValue(forKey: stream),
               now.timeIntervalSince(since) >= Self.stableInterval {
                attempts[stream] = 0
            }
            let attempt = attempts[stream, default: 0]
            attempts[stream] = attempt + 1
            let delay = min(RetryBackoff.delay(attempt: attempt), Self.maximumDelay)
            return .restart(after: delay, reauthenticate: end == .unauthorized)
        }
    }
}
