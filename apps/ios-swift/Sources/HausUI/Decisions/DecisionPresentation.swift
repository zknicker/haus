import Foundation
import HausModels

/// An open Decision addressed to the person (ADR 0066), as the Inbox shows
/// it: who asks and where, the question, its short evidence, the media the
/// asker attached, and two to four options, one recommended.
public struct DecisionPresentation: Identifiable, Hashable, Sendable {
    public let id: String
    public let messageID: String
    public let chatID: String
    public let asker: DecisionAsker
    /// Where it was asked: a Channel, a Captain chat, or a Task.
    public let source: String
    public let question: String
    public let evidence: String
    public let attachments: [MessageAttachmentPresentation]
    public let options: [String]
    public let recommendedIndex: Int
    public let due: DecisionDue?
    public let createdAt: Date

    public init(
        id: String,
        messageID: String,
        chatID: String,
        asker: DecisionAsker,
        source: String,
        question: String,
        evidence: String,
        attachments: [MessageAttachmentPresentation] = [],
        options: [String],
        recommendedIndex: Int,
        due: DecisionDue? = nil,
        createdAt: Date
    ) {
        self.id = id
        self.messageID = messageID
        self.chatID = chatID
        self.asker = asker
        self.source = source
        self.question = question
        self.evidence = evidence
        self.attachments = attachments
        self.options = options
        self.recommendedIndex = recommendedIndex
        self.due = due
        self.createdAt = createdAt
    }
}

/// Who asks: a Captain, or a Captain's crew working a Task.
public struct DecisionAsker: Hashable, Sendable {
    public let author: MessageAuthorPresentation
    public let isCrew: Bool

    public init(author: MessageAuthorPresentation, isCrew: Bool = false) {
        self.author = author
        self.isCrew = isCrew
    }

    public var name: String { author.name }

    public var label: String {
        isCrew ? "\(author.name)'s crew" : author.name
    }
}

/// A Decision as its Message's card in a conversation. Everyone sees it; only
/// the addressee answers.
public struct DecisionCardPresentation: Hashable, Sendable {
    public let decisionID: String
    public let question: String
    public let evidence: String
    public let options: [String]
    public let recommendedIndex: Int
    /// The addressee's name, which the footer and the closed line use.
    public let addresseeName: String
    public let asker: MessageAuthorPresentation
    public let due: DecisionDue?
    public let state: DecisionCardState

    public init(
        decisionID: String,
        question: String,
        evidence: String,
        options: [String],
        recommendedIndex: Int,
        addresseeName: String,
        asker: MessageAuthorPresentation,
        due: DecisionDue?,
        state: DecisionCardState
    ) {
        self.decisionID = decisionID
        self.question = question
        self.evidence = evidence
        self.options = options
        self.recommendedIndex = recommendedIndex
        self.addresseeName = addresseeName
        self.asker = asker
        self.due = due
        self.state = state
    }

    /// What a resolved Decision says under its question, nil while it is open.
    public var resolution: DecisionResolution? {
        switch state {
        case .open: nil
        case let .answered(answer): DecisionResolution(answer: answer, byline: "Answered by \(addresseeName)")
        case .withdrawn: DecisionResolution(answer: nil, byline: "Withdrawn by \(asker.name)")
        case let .closed(reason): DecisionResolution(answer: nil, byline: "Closed: \(reason)")
        }
    }
}

/// A resolved Decision's line: the answer when there is one, then who settled it.
public struct DecisionResolution: Hashable, Sendable {
    public let answer: String?
    public let byline: String

    public var line: String {
        answer.map { "\($0) · \(byline)" } ?? byline
    }
}

public enum DecisionCardState: Hashable, Sendable {
    case open(isAddressee: Bool)
    /// The chosen option or the free answer, when the transcript holds it.
    case answered(String?)
    case withdrawn
    case closed(String)
}

/// What a Decision card does, installed by the App at its root. Transcript
/// rows are hosted cells that inherit no custom environment, as with
/// `InAppReferenceRoutes`. Nothing installed (previews, tests) does nothing.
@MainActor
public enum DecisionCardActions {
    /// Sends the addressee's answer; true once the Server took it.
    public static var answer: ((String, DecisionAnswer) async -> Bool)?
    /// Opens the Decision full screen, for an answer in the person's words.
    public static var openDecision: ((String) -> Void)?
}
