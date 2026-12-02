import Foundation
import Observation

/// The person's open Decisions in arrival order, one and done (ADR 0065): an
/// answer or a skip closes a Decision, it leaves the Inbox, and the next one
/// opens. There is no Undo. Prototype; nothing is sent.
@MainActor
@Observable
public final class DecisionsModel {
    public private(set) var open: [DecisionPresentation]
    /// The Decision on screen, if any.
    public var selectedID: String?
    public var skipping: DecisionPresentation?
    public private(set) var sent: SentAnswer?

    public struct SentAnswer: Equatable, Sendable {
        public let id = UUID()
        public let captainName: String
    }

    public init(open: [DecisionPresentation], selectedID: String? = nil) {
        self.open = open
        self.selectedID = selectedID
    }

    public var selected: DecisionPresentation? {
        open.first { $0.id == selectedID }
    }

    public func answer(_ decision: DecisionPresentation) {
        close(decision)
        sent = SentAnswer(captainName: decision.author.captainName)
    }

    public func skip(_ decision: DecisionPresentation) {
        close(decision)
        skipping = nil
    }

    public func dismissSent() {
        sent = nil
    }

    private func close(_ decision: DecisionPresentation) {
        guard let index = open.firstIndex(of: decision) else { return }
        open.remove(at: index)
        if selectedID == decision.id {
            selectedID = open.indices.contains(index) ? open[index].id : open.first?.id
        }
    }
}
