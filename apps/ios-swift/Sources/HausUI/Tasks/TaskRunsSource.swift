import Foundation
import HausModels
import Observation

/// What a Task chat asks the App for: its agent's runs and the one live now.
/// A new live run changes the request, so the chat reconnects for it.
public struct TaskRunsRequest: Hashable, Sendable {
    public let agentID: String
    public let liveRunID: String?

    public init(agentID: String, liveRunID: String?) {
        self.agentID = agentID
        self.liveRunID = liveRunID
    }
}

/// A Task chat's run reads: the agent's settled turns, their outlines, the
/// live run's journal, and each opened run's journal, filled by the App while
/// the chat is open. Any reader of the Task chat may read them.
@MainActor
@Observable
public final class TaskRunsContent {
    public private(set) var turns: [AgentTurn]?
    public private(set) var outlinesByRunID: [String: AgentExecutionOutlineEntry] = [:]
    public private(set) var journalsByRunID: [String: AgentExecutionJournal] = [:]
    /// Runs whose journal was asked for and could not be read.
    public private(set) var unreadableRunIDs: Set<String> = []
    /// The run that just settled, held as live until the turn list reports it.
    public private(set) var settlingRunID: String?
    /// Bumped on every write, so table-hosted rows re-host when a run changes.
    public private(set) var revision = 0

    public init() {}

    public func setTurns(_ turns: [AgentTurn]) {
        guard self.turns != turns else { return }
        self.turns = turns
        if let settlingRunID, turns.contains(where: { $0.runID == settlingRunID }) {
            self.settlingRunID = nil
        }
        revision += 1
    }

    public func setOutlines(_ entries: [AgentExecutionOutlineEntry]) {
        for entry in entries where outlinesByRunID[entry.runID] != entry {
            outlinesByRunID[entry.runID] = entry
            revision += 1
        }
    }

    public func setJournal(_ result: AgentExecutionJournalResult) {
        switch result {
        case .missing(_, let runID):
            setJournalUnreadable(runID: runID)
        case .available(_, let journal):
            guard journalsByRunID[journal.runID] != journal else { return }
            journalsByRunID[journal.runID] = journal
            revision += 1
        }
    }

    public func setJournalUnreadable(runID: String) {
        guard unreadableRunIDs.insert(runID).inserted else { return }
        revision += 1
    }

    /// Whether the read of a run's journal has landed, found or not.
    func hasReadJournal(runID: String) -> Bool {
        journalsByRunID[runID] != nil || unreadableRunIDs.contains(runID)
    }

    func settle(runID: String) {
        settlingRunID = runID
        revision += 1
    }

    func outline(runID: String) -> AgentExecutionOutline? {
        if case .available(let outline) = outlinesByRunID[runID] { return outline }
        return nil
    }
}

/// The App's side of a Task chat's runs. `liveRun` reads the Captains model's
/// observed state; `connect` reads the turns and follows the live run's
/// journal while the chat is open; `loadOutlines` reads the settled runs it
/// shows; `loadJournal` reads a settled run's journal once its work opens, or
/// at once for a run that failed;
/// `stop` stops the Task's agent, as desktop's composer Stop does.
public struct TaskRunsSource: Sendable {
    public let liveRun: @MainActor @Sendable (_ agentID: String) -> TurnLiveRun?
    public let connect: @MainActor @Sendable (_ request: TaskRunsRequest, _ content: TaskRunsContent) async -> Void
    public let loadOutlines: @MainActor @Sendable (_ agentID: String, _ runIDs: [String], _ content: TaskRunsContent) async -> Void
    public let loadJournal: @MainActor @Sendable (_ agentID: String, _ runID: String, _ content: TaskRunsContent) async -> Void
    public let stop: @MainActor @Sendable (_ agentID: String) async throws -> Void

    public init(
        liveRun: @escaping @MainActor @Sendable (String) -> TurnLiveRun?,
        connect: @escaping @MainActor @Sendable (TaskRunsRequest, TaskRunsContent) async -> Void,
        loadOutlines: @escaping @MainActor @Sendable (String, [String], TaskRunsContent) async -> Void,
        loadJournal: @escaping @MainActor @Sendable (String, String, TaskRunsContent) async -> Void,
        stop: @escaping @MainActor @Sendable (String) async throws -> Void
    ) {
        self.liveRun = liveRun
        self.connect = connect
        self.loadOutlines = loadOutlines
        self.loadJournal = loadJournal
        self.stop = stop
    }
}
