import Foundation
import HausModels
import HausTransport
import Observation
import OSLog

/// The Activity tab's log: every Captain's settled turns on the active
/// Server, newest first, from `agent.serverTurns` a page at a time. `turns`
/// stays nil until the first page lands, so the tab stays blank rather than
/// empty; a refresh replaces the pages, and Load older appends the next one.
@MainActor
@Observable
public final class ActivityLogModel {
    public private(set) var turns: [AgentTurn]?
    public private(set) var hasOlder = false
    public private(set) var isLoadingOlder = false
    public private(set) var failed = false

    @ObservationIgnored private let client: TRPCClient
    @ObservationIgnored private let scope: ServerScope
    @ObservationIgnored private var reads = ReadSequence<WholeList>()
    @ObservationIgnored private var nextBefore: ServerTurnsCursor?
    @ObservationIgnored private static let logger = Logger(subsystem: "chat.haus.ios", category: "activity")

    public init(client: TRPCClient, scope: ServerScope) {
        self.client = client
        self.scope = scope
    }

    /// A Server switch: the log goes blank until the new Server's first page.
    public func reset() {
        turns = nil
        nextBefore = nil
        hasOlder = false
        failed = false
        reads.reset()
    }

    /// The newest page, replacing whatever was loaded. A failure keeps the
    /// log it had, and marks it failed only when there was none.
    public func refresh() async {
        do {
            let read = try reads.begin(.all, in: scope)
            let page = try await client.call(
                ServerTurnsProcedures.serverTurns,
                ServerTurnsInput(before: nil, serverID: read.serverID)
            )
            guard scope.accepts(read, in: reads) else { return }
            land(page, replacing: true)
        } catch is CancellationError {
            return
        } catch {
            Self.logger.error("Reading Activity failed: \(error.localizedDescription, privacy: .public)")
            if turns == nil { failed = true }
        }
    }

    /// The next older page, after the last one loaded.
    public func loadOlder() async {
        guard let cursor = nextBefore, !isLoadingOlder else { return }
        isLoadingOlder = true
        defer { isLoadingOlder = false }
        do {
            let read = try reads.begin(.all, in: scope)
            let page = try await client.call(
                ServerTurnsProcedures.serverTurns,
                ServerTurnsInput(before: cursor, serverID: read.serverID)
            )
            guard scope.accepts(read, in: reads) else { return }
            land(page, replacing: false)
        } catch {
            Self.logger.error("Reading older Activity failed: \(error.localizedDescription, privacy: .public)")
        }
    }

    private func land(_ page: ServerTurnsPage, replacing: Bool) {
        let kept = replacing ? [] : (turns ?? [])
        let known = Set(kept.map(\.id))
        turns = kept + page.turns.filter { !known.contains($0.id) }
        nextBefore = page.nextBefore
        hasOlder = page.nextBefore != nil
        failed = false
    }
}

/// The log's turns under the day each started, newest day first.
public enum ActivityLogDays {
    public struct Day: Identifiable, Equatable, Sendable {
        public let start: Date
        public let turns: [AgentTurn]

        public var id: Date { start }
    }

    public static func days(_ turns: [AgentTurn], calendar: Calendar = .current) -> [Day] {
        let grouped = Dictionary(grouping: turns) { calendar.startOfDay(for: $0.startedAt) }
        return grouped.keys.sorted(by: >).map { start in
            Day(start: start, turns: grouped[start, default: []].sorted { $0.startedAt > $1.startedAt })
        }
    }
}
