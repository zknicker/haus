import Foundation

/// A typed question a Captain put to the person: what to decide, the short
/// evidence behind it, optional media, and two to four numbered options, one
/// of them the Captain's recommendation. Prototype.
public struct DecisionPresentation: Identifiable, Hashable, Sendable {
    public let id: String
    public let author: DecisionAuthor
    public let question: String
    public let evidence: [String]
    /// What the person asked for that led here, quoted small above the question.
    public let originalAsk: String
    public let media: DecisionMedia?
    public let options: [DecisionOption]
    public let priority: DecisionPriority
    public let createdAt: Date

    public init(
        id: String,
        author: DecisionAuthor,
        question: String,
        evidence: [String],
        originalAsk: String,
        media: DecisionMedia? = nil,
        options: [DecisionOption],
        priority: DecisionPriority,
        createdAt: Date
    ) {
        self.id = id
        self.author = author
        self.question = question
        self.evidence = evidence
        self.originalAsk = originalAsk
        self.media = media
        self.options = options
        self.priority = priority
        self.createdAt = createdAt
    }
}

/// Who asks: a Captain, or a Captain's crew working a Task.
public struct DecisionAuthor: Hashable, Sendable {
    public let captainID: String
    public let captainName: String
    public let isCrew: Bool

    public init(captainID: String, captainName: String, isCrew: Bool = false) {
        self.captainID = captainID
        self.captainName = captainName
        self.isCrew = isCrew
    }

    public var label: String {
        isCrew ? "\(captainName)'s crew" : captainName
    }
}

public struct DecisionOption: Hashable, Sendable {
    public let title: String
    public let isRecommended: Bool

    public init(_ title: String, recommended: Bool = false) {
        self.title = title
        isRecommended = recommended
    }
}

public enum DecisionPriority: Int, Hashable, Sendable {
    case normal, high, urgent
}

public enum DecisionMedia: Hashable, Sendable {
    /// Designs to choose between, drawn as product thumbnails.
    case designs([DecisionDesign])
    case bars(title: String, [DecisionBar])
}

public struct DecisionDesign: Hashable, Sendable {
    public let name: String
    /// The garment color as 0xRRGGBB.
    public let color: UInt32

    public init(_ name: String, color: UInt32) {
        self.name = name
        self.color = color
    }
}

public struct DecisionBar: Hashable, Sendable {
    public let label: String
    public let value: Double

    public init(_ label: String, _ value: Double) {
        self.label = label
        self.value = value
    }
}

/// Work a Captain picked up after an answer, until it settles.
public struct DecisionWork: Identifiable, Hashable, Sendable {
    public let id: String
    public let title: String
    public let author: DecisionAuthor
    public let startedAt: Date

    public init(id: String, title: String, author: DecisionAuthor, startedAt: Date) {
        self.id = id
        self.title = title
        self.author = author
        self.startedAt = startedAt
    }
}

/// An answered or hidden decision and what the person said.
public struct ClosedDecision: Identifiable, Hashable, Sendable {
    public let decision: DecisionPresentation
    public let outcome: String

    public var id: String { decision.id }
}
