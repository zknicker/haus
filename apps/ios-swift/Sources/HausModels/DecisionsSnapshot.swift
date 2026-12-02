import Foundation

/// What the Decisions widget shows: the person's open Decisions in the order
/// they arrived (ADR 0065). Prototype; only the Debug fixture writes it.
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
