import Foundation
import Observation

/// The person's queue of open decisions and what happens to them on this
/// screen: an answer or a skip closes one and selects the next, and the last
/// answer can be undone while its banner shows. Prototype; nothing is sent.
@MainActor
@Observable
public final class DecisionsModel {
    public enum Filter: Hashable, CaseIterable, Sendable {
        case needsYou, inProgress, closed
    }

    public private(set) var open: [DecisionPresentation]
    public private(set) var working: [DecisionWork]
    public private(set) var closed: [ClosedDecision] = []
    public var filter = Filter.needsYou
    public var selectedID: String?
    public var skipping: DecisionPresentation?
    public private(set) var sent: SentAnswer?

    public struct SentAnswer: Equatable, Sendable {
        public let id = UUID()
        public let decision: DecisionPresentation
        public let index: Int
        public let outcome: String
    }

    public init(open: [DecisionPresentation], working: [DecisionWork], selectedID: String? = nil) {
        self.open = open
        self.working = working
        self.selectedID = selectedID
    }

    public var selected: DecisionPresentation? {
        open.first { $0.id == selectedID } ?? closed.first { $0.id == selectedID }?.decision
    }

    public func answer(_ decision: DecisionPresentation, with outcome: String) {
        close(decision, outcome: outcome)
        sent = SentAnswer(decision: decision, index: closedIndex, outcome: outcome)
    }

    public func hide(_ decision: DecisionPresentation, reason: String) {
        close(decision, outcome: reason.isEmpty ? "Hidden" : "Hidden: \(reason)")
        skipping = nil
    }

    public func undo() {
        guard let sent else { return }
        closed.removeAll { $0.id == sent.decision.id }
        open.insert(sent.decision, at: min(sent.index, open.count))
        selectedID = sent.decision.id
        self.sent = nil
    }

    public func dismissSent() {
        sent = nil
    }

    private var closedIndex = 0

    private func close(_ decision: DecisionPresentation, outcome: String) {
        guard let index = open.firstIndex(of: decision) else { return }
        closedIndex = index
        open.remove(at: index)
        closed.insert(ClosedDecision(decision: decision, outcome: outcome), at: 0)
        if selectedID == decision.id {
            selectedID = open.indices.contains(index) ? open[index].id : open.last?.id
        }
    }
}
