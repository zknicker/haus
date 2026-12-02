import Foundation
import HausModels
import HausTransport
import Observation
import OSLog

/// The viewer's open Decisions (`decision.listOpen`, ADR 0066), oldest first,
/// and answering them. One and done: an answer closes a Decision and it leaves
/// at once. There is no skip and no Undo. The list stays absent until its
/// first read, so "nothing needs you" is never confused with "not yet known".
@MainActor
@Observable
public final class DecisionsModel {
    public internal(set) var open: [OpenDecision]? {
        get { storedOpen }
        set {
            guard storedOpen != newValue else { return }
            storedOpen = newValue
            onOpenChange()
        }
    }
    private var storedOpen: [OpenDecision]?
    /// The Decisions whose answer is on its way.
    public private(set) var answering: Set<String> = []
    /// The last answer that reached the Server, for "Sent to <Captain>".
    public private(set) var lastSent: SentDecisionAnswer?
    /// Called after each write that changes the open Decisions.
    @ObservationIgnored public var onOpenChange: @MainActor () -> Void = {}

    @ObservationIgnored let client: TRPCClient
    @ObservationIgnored let scope: ServerScope
    @ObservationIgnored var reads = ReadSequence<WholeList>()

    public init(client: TRPCClient, scope: ServerScope) {
        self.client = client
        self.scope = scope
    }

    public func reset() {
        open = nil
        answering = []
        lastSent = nil
        reads.reset()
    }

    public func decision(id: String) -> OpenDecision? {
        open?.first { $0.id == id }
    }

    /// The open Decision whose Message this is, for a push that names it.
    public func decision(messageID: String) -> OpenDecision? {
        open?.first { $0.decision.messageID == messageID }
    }

    /// The Decision after `id` in arrival order, or the first left.
    public func next(after id: String) -> OpenDecision? {
        guard let open else { return nil }
        let rest = open.filter { $0.id != id }
        guard let index = open.firstIndex(where: { $0.id == id }) else { return rest.first }
        return rest.indices.contains(index) ? rest[index] : rest.first
    }

    // MARK: - Reads

    public func reload() async throws {
        let read = try beginRead()
        let loaded = try await client.call(DecisionProcedures.listOpen, ServerScopeInput(serverID: read.serverID))
        land(loaded, for: read)
    }

    public func beginRead() throws -> ScopedRead<WholeList> {
        try reads.begin(.all, in: scope)
    }

    @discardableResult
    public func land(_ decisions: [OpenDecision], for read: ScopedRead<WholeList>) -> Bool {
        guard scope.accepts(read, in: reads) else { return false }
        open = decisions
        return true
    }

    /// Reads again, keeping the previous list when the read fails.
    public func refresh() async {
        guard scope.ticket != nil else { return }
        do {
            try await reload()
        } catch {
            Self.logger.error("Refreshing decisions failed: \(error.localizedDescription, privacy: .public)")
        }
    }

    /// A stream start reconciles the list once it is held.
    public func recover(_ projections: Set<RealtimeProjection>) async {
        guard projections.contains(.openDecisions), open != nil else { return }
        await refresh()
    }

    // MARK: - Answering

    /// Sends one answer. A Decision someone else closed first reads as
    /// `alreadyClosed`; any other refusal throws.
    public func answer(_ decisionID: String, _ answer: DecisionAnswer) async throws -> DecisionAnswerOutcome {
        let ticket = try beginAnswer(decisionID)
        defer { answering.remove(decisionID) }
        let input = DecisionAnswerInput(
            serverID: ticket.serverID,
            decisionID: decisionID,
            nonce: "decision-answer-\(UUID().uuidString.lowercased())",
            answer: answer
        )
        do {
            _ = try await client.call(DecisionProcedures.answer, input)
        } catch let error as TRPCError where error.domainCode == "CONFLICT" {
            settleAnswer(decisionID, outcome: .alreadyClosed, ticket: ticket)
            return .alreadyClosed
        }
        settleAnswer(decisionID, outcome: .answered, ticket: ticket)
        return .answered
    }

    /// Lands the outcome at once, so the screen can advance and show "Sent
    /// to", and reconciles the list in the background.
    @discardableResult
    public func settleAnswer(
        _ decisionID: String,
        outcome: DecisionAnswerOutcome,
        ticket: ServerTicket
    ) -> Task<Void, Never> {
        switch outcome {
        case .answered: landAnswer(decisionID, ticket: ticket)
        case .alreadyClosed: landClosed(decisionID, ticket: ticket)
        }
        return Task { [weak self] in await self?.refresh() }
    }

    public func beginAnswer(_ decisionID: String) throws -> ServerTicket {
        let ticket = try scope.requireTicket()
        answering.insert(decisionID)
        return ticket
    }

    /// The answer reached the Server: the Decision leaves, and no read begun
    /// before the answer may bring it back.
    @discardableResult
    public func landAnswer(_ decisionID: String, ticket: ServerTicket) -> Bool {
        let asker = decision(id: decisionID)?.decision.askerAgentID
        guard landClosed(decisionID, ticket: ticket) else { return false }
        lastSent = asker.map { SentDecisionAnswer(decisionID: decisionID, askerAgentID: $0) }
        return true
    }

    public func dismissSent() {
        lastSent = nil
    }

    @discardableResult
    func landClosed(_ decisionID: String, ticket: ServerTicket) -> Bool {
        guard scope.isCurrent(ticket) else { return false }
        _ = try? reads.begin(.all, in: scope)
        open = open?.filter { $0.id != decisionID }
        return true
    }

    static let logger = Logger(subsystem: "chat.haus.ios", category: "decisions")
}

public enum DecisionAnswerOutcome: Equatable, Sendable {
    case answered
    /// Closed before this answer arrived; nothing was written.
    case alreadyClosed
}

public struct SentDecisionAnswer: Equatable, Sendable {
    public let decisionID: String
    public let askerAgentID: String
}
