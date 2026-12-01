import Foundation

/// What the Decisions widget shows: how many decisions wait on the person and
/// the top ones in rank order, each with its options. Prototype; only the
/// Debug fixture writes it.
public struct DecisionsSnapshot: Codable, Equatable, Sendable {
    public static let kind = "chat.haus.ios.Decisions"

    public let serverID: String
    public let openCount: Int
    /// Work Captains picked up after an answer, not yet settled.
    public let inProgressCount: Int
    /// Decisions the person answered since midnight.
    public let answeredTodayCount: Int
    public let decisions: [DecisionCard]
    /// The work in progress, as cards whose question is the work's title.
    public let inProgress: [DecisionCard]

    public init(
        serverID: String,
        openCount: Int,
        inProgressCount: Int,
        answeredTodayCount: Int,
        decisions: [DecisionCard],
        inProgress: [DecisionCard] = []
    ) {
        self.serverID = serverID
        self.openCount = openCount
        self.inProgressCount = inProgressCount
        self.answeredTodayCount = answeredTodayCount
        self.decisions = decisions
        self.inProgress = inProgress
    }

    /// One card per Captain asking, in rank order, for the faces stack.
    public var askers: [DecisionCard] {
        decisions.reduce(into: [DecisionCard]()) { askers, card in
            if !askers.contains(where: { $0.captainID == card.captainID }) { askers.append(card) }
        }
    }

    public var avatarFiles: Set<String> {
        Set(decisions.compactMap(\.avatarFile))
    }
}

public struct DecisionCard: Codable, Equatable, Identifiable, Sendable {
    public let id: String
    public let captainID: String
    /// "Blippy" or "Blippy's crew".
    public let asker: String
    public let avatarFile: String?
    public let question: String
    public let evidence: String
    public let options: [String]
    /// The option the Captain recommends, by index.
    public let recommended: Int
    public let isUrgent: Bool
    /// A deadline worth a chip, such as "Due tonight".
    public let due: String?
    /// Asked by a Captain's crew working a Task.
    public let isCrew: Bool
    public let createdAt: Date

    public init(
        id: String,
        captainID: String,
        asker: String,
        avatarFile: String?,
        question: String,
        evidence: String,
        options: [String],
        recommended: Int,
        isUrgent: Bool,
        due: String? = nil,
        isCrew: Bool = false,
        createdAt: Date
    ) {
        self.due = due
        self.isCrew = isCrew
        self.id = id
        self.captainID = captainID
        self.asker = asker
        self.avatarFile = avatarFile
        self.question = question
        self.evidence = evidence
        self.options = options
        self.recommended = recommended
        self.isUrgent = isUrgent
        self.createdAt = createdAt
    }
}
