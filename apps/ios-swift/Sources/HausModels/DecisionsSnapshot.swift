import Foundation

/// What the Decisions widget shows: the person's open Decisions in the order
/// they arrived (ADR 0065, specs/ios-widgets.md). The app writes it from
/// `decision.listOpen`.
public struct DecisionsSnapshot: Codable, Equatable, Sendable {
    public static let kind = "chat.haus.ios.Decisions"

    public let serverID: String
    public let decisions: [DecisionCard]

    public init(serverID: String, decisions: [DecisionCard]) {
        self.serverID = serverID
        self.decisions = decisions
    }

    public var openCount: Int {
        decisions.count
    }

    public var avatarFiles: Set<String> {
        Set(decisions.compactMap(\.avatarFile))
    }

    /// A face's file name, stable across launches: FNV-1a of its avatar URL.
    public static func avatarFileName(for url: URL) -> String {
        let hash = url.absoluteString.utf8.reduce(UInt64(14_695_981_039_346_656_037)) {
            ($0 ^ UInt64($1)) &* 1_099_511_628_211
        }
        return String(hash, radix: 16) + ".png"
    }
}

/// One open Decision as the widget draws it: who asks, the question, and its
/// due label.
public struct DecisionCard: Codable, Equatable, Identifiable, Sendable {
    public let id: String
    public let captainID: String
    /// "Blippy" or "Blippy's crew".
    public let asker: String
    public let avatarFile: String?
    public let question: String
    /// The due label, such as "Due tonight" or "Past due".
    public let due: String?
    public let isPastDue: Bool
    /// Asked by a Captain's crew working a Task.
    public let isCrew: Bool
    public let createdAt: Date

    public init(
        id: String,
        captainID: String,
        asker: String,
        avatarFile: String?,
        question: String,
        due: String? = nil,
        isPastDue: Bool = false,
        isCrew: Bool = false,
        createdAt: Date
    ) {
        self.id = id
        self.captainID = captainID
        self.asker = asker
        self.avatarFile = avatarFile
        self.question = question
        self.due = due
        self.isPastDue = isPastDue
        self.isCrew = isCrew
        self.createdAt = createdAt
    }
}
