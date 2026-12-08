import Foundation
import HausModels

/// One run of a Task's agent, settled or still going (desktop's `task-runs.ts`).
public struct TaskRun: Identifiable, Hashable, Sendable {
    public enum Phase: Hashable, Sendable {
        case running
        case completed
        case failed(reason: String?)
        case interrupted
    }

    public let runID: String
    public let phase: Phase
    /// Nil only on a live run the turn list has not reported yet.
    public let startedAt: Date?
    public let endedAt: Date?

    public var id: String { runID }

    var isRunning: Bool { phase == .running }

    /// Settled runs from the agent's turns, oldest first, then the live run and
    /// the one that just settled while the turn list catches up with it.
    static func merged(turns: [AgentTurn], liveRunID: String?, settlingRunID: String?) -> [TaskRun] {
        let settled = turns.sorted { $0.startedAt < $1.startedAt }.map { turn in
            TaskRun(runID: turn.runID, phase: phase(turn), startedAt: turn.startedAt, endedAt: turn.endedAt)
        }
        let known = Set(settled.map(\.runID))
        var live: [TaskRun] = []
        for runID in [settlingRunID, liveRunID].compactMap(\.self) where !known.contains(runID) && !live.contains(where: { $0.runID == runID }) {
            live.append(TaskRun(runID: runID, phase: .running, startedAt: nil, endedAt: nil))
        }
        return settled + live
    }

    private static func phase(_ turn: AgentTurn) -> Phase {
        switch turn.status {
        case .completed: .completed
        case .interrupted: .interrupted
        case .failed: .failed(reason: turn.failureKind.flatMap(TaskRunFailure.reason))
        }
    }
}

/// Where each run's steps sit in a Task chat, ported from desktop's
/// `task-run-placement.ts`: above the agent message the run wrote, else before
/// the first message after it started, else after the last message. A live run
/// always waits at the end.
struct TaskRunPlacement: Hashable {
    var anchored: [String: TaskRun] = [:]
    var beforeMessage: [String: [TaskRun]] = [:]
    var trailing: [TaskRun] = []
    /// The settled runs whose outlines the chat reads, newest last.
    var outlineRunIDs: [String] = []

    static let empty = TaskRunPlacement()

    init() {}

    init(messages: [MessagePresentation], runs: [TaskRun], hasOlderHistory: Bool) {
        var firstMessageByRun: [String: String] = [:]
        for message in messages where message.author.kind == .captain {
            if let runID = message.runID, firstMessageByRun[runID] == nil {
                firstMessageByRun[runID] = message.id
            }
        }
        let earliest = hasOlderHistory ? messages.first?.createdAt : nil
        let shown = runs.filter { run in
            guard !run.isRunning, let earliest else { return true }
            return (run.startedAt ?? .distantFuture) >= earliest
        }
        for run in shown {
            if let messageID = firstMessageByRun[run.runID] {
                anchored[messageID] = run
                continue
            }
            let next = run.isRunning ? nil : messages.first { message in
                run.startedAt.map { message.createdAt > $0 } ?? false
            }
            if let next {
                beforeMessage[next.id, default: []].append(run)
            } else {
                trailing.append(run)
            }
        }
        outlineRunIDs = Array(shown.filter { !$0.isRunning }.map(\.runID).suffix(AgentExecutionOutlinesInput.maximumRuns))
    }
}

/// Why a run failed, in desktop's words (`agent-turn-outcome.ts`).
enum TaskRunFailure {
    static func reason(_ kind: String) -> String? {
        switch kind {
        case "authentication": "Needs sign-in"
        case "configuration": "Configuration error"
        case "input": "Invalid input"
        case "rate-limit": "Rate limited"
        case "session-resume": "Session could not resume"
        case "timeout": "Timed out"
        case "transport": "Connection lost"
        default: nil
        }
    }
}
