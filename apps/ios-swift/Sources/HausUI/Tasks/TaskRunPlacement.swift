import Foundation
import HausModels

/// One run of a Task's agent, settled or still going (desktop's `task-runs.ts`).
public struct TaskRun: Identifiable, Hashable, Sendable {
    public enum Phase: Hashable, Sendable {
        case running
        case completed
        case failed(kind: String?)
        case interrupted
    }

    public let runID: String
    public let phase: Phase
    /// Nil only on a live run the turn list has not reported yet.
    public let startedAt: Date?
    public let endedAt: Date?

    public var id: String { runID }

    var isRunning: Bool { phase == .running }

    /// A run that failed before its agent could start, and will fail the same
    /// way until a person steps in.
    var isStuck: Bool {
        phase == .failed(kind: "authentication") || phase == .failed(kind: "checkout")
    }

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
        case .failed: .failed(kind: turn.failureKind)
        }
    }
}

/// The work one run did before one of its replies, or after its last.
struct TaskWorkStretch: Identifiable, Hashable {
    let id: String
    let run: TaskRun
    let window: TaskWorkWindow
}

/// Where a Task chat hangs its work, ported from desktop's
/// `task-run-placement.ts`. Each agent reply leads with the work since the
/// run's previous reply. The work after a run's last reply sits before the
/// first message after the run ended, else after the last message; a live run
/// always waits at the end.
struct TaskRunPlacement: Hashable {
    var inTurn: [String: TaskWorkStretch] = [:]
    var beforeMessage: [String: [TaskWorkStretch]] = [:]
    var trailing: [TaskWorkStretch] = []
    /// The Task's latest run, when it stopped because the repo would not open.
    var awaitsRepoRunID: String?
    /// Stuck runs another stuck run follows before the next message; only the
    /// last says why.
    var failsAgain: Set<String> = []
    /// The settled runs whose outlines the chat reads, newest last.
    var outlineRunIDs: [String] = []

    static let empty = TaskRunPlacement()

    init() {}

    init(messages: [MessagePresentation], runs: [TaskRun], hasOlderHistory: Bool) {
        let earliest = hasOlderHistory ? messages.first?.createdAt : nil
        let shown = runs.filter { run in
            guard !run.isRunning, let earliest else { return true }
            return (run.startedAt ?? .distantFuture) >= earliest
        }
        for run in shown {
            let replies = messages.filter { $0.author.kind == .captain && $0.runID == run.runID }
            for (index, reply) in replies.enumerated() {
                inTurn[reply.id] = TaskWorkStretch(
                    id: "\(run.runID):\(reply.id)",
                    run: run,
                    window: TaskWorkWindow(from: index > 0 ? replies[index - 1].createdAt : nil, to: reply.createdAt, isLast: false)
                )
            }
            let last = TaskWorkStretch(
                id: "\(run.runID):last",
                run: run,
                window: TaskWorkWindow(from: replies.last?.createdAt, to: nil, isLast: true)
            )
            let next = run.isRunning ? nil : messages.first { message in
                run.endedAt.map { message.createdAt > $0 } ?? false
            }
            if let next {
                beforeMessage[next.id, default: []].append(last)
            } else {
                trailing.append(last)
            }
        }
        awaitsRepoRunID = runs.last.flatMap { $0.phase == .failed(kind: "checkout") ? $0.runID : nil }
        failsAgain = Set((Array(beforeMessage.values) + [trailing]).flatMap { stretches in
            stretches.map(\.run).filter(\.isStuck).map(\.runID).dropLast()
        })
        outlineRunIDs = Array(shown.filter { !$0.isRunning }.map(\.runID).suffix(AgentExecutionOutlinesInput.maximumRuns))
    }

    /// Whether a stretch is where its run says why it failed.
    func showsFailure(_ stretch: TaskWorkStretch) -> Bool {
        guard stretch.window.isLast, case .failed = stretch.run.phase else { return false }
        return !failsAgain.contains(stretch.run.runID)
    }

    /// The runs that say why they failed, whose journals the chat reads
    /// without anyone opening their work.
    var failureRunIDs: [String] {
        (beforeMessage.values.flatMap(\.self) + trailing).filter(showsFailure).map(\.run.runID).sorted()
    }
}

/// Why a run failed, in desktop's words (`agent-turn-outcome.ts`).
enum TaskRunFailure {
    static func reason(_ kind: String) -> String? {
        switch kind {
        case "authentication": "Needs sign-in"
        case "checkout": "Repo could not be opened"
        case "configuration": "Configuration error"
        case "input": "Context too long"
        case "rate-limit": "Rate limited"
        case "restart": "Cut off by a Haus restart"
        case "session-resume": "Session could not resume"
        case "timeout": "Timed out"
        case "transport": "Connection lost"
        case "update": "Cut off by a Haus update"
        default: nil
        }
    }
}
