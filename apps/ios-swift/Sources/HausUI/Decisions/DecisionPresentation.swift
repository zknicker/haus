import Foundation

/// A Decision addressed to the person (ADR 0065): what to decide, the short
/// evidence behind it, at most one media block, and two to four options, one
/// of them the asker's recommendation. Prototype.
public struct DecisionPresentation: Identifiable, Hashable, Sendable {
    public let id: String
    public let author: DecisionAuthor
    /// Where the Decision was written: a Channel, a Captain chat, or a Task.
    public let source: String
    public let question: String
    public let evidence: [String]
    public let media: DecisionMedia?
    public let options: [DecisionOption]
    public let due: DecisionDue?
    public let createdAt: Date

    public init(
        id: String,
        author: DecisionAuthor,
        source: String,
        question: String,
        evidence: [String],
        media: DecisionMedia? = nil,
        options: [DecisionOption],
        due: DecisionDue? = nil,
        createdAt: Date
    ) {
        self.id = id
        self.author = author
        self.source = source
        self.question = question
        self.evidence = evidence
        self.media = media
        self.options = options
        self.due = due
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

/// The optional due time, only ever a label: "Due tonight", or "Past due"
/// once it has gone by.
public struct DecisionDue: Hashable, Sendable {
    public let label: String
    public let isPast: Bool

    public init(_ label: String, isPast: Bool = false) {
        self.label = label
        self.isPast = isPast
    }
}

public enum DecisionMedia: Hashable, Sendable {
    /// Designs to choose between, drawn as product thumbnails.
    case designs([DecisionDesign])
    case bars(title: String, [DecisionBar])
    /// A chart the asker attached as an image, with its file name.
    case chartImage(fileName: String, [Double])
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

/// Why the person skipped: one tap, plus optional words for the asker.
public enum DecisionSkipReason: String, CaseIterable, Hashable, Sendable {
    case askSomeoneElse = "Ask someone else"
    case notNeeded = "Not needed anymore"
    case youDecide = "You decide"
    case tooEarly = "Too early"
}
