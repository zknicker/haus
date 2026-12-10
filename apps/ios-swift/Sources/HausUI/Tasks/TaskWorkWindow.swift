import Foundation
import HausModels

/// The stretch of one run a work row covers, desktop's `work-window.ts`: from
/// the agent's previous reply (or the run's start) up to the reply it leads
/// (or the run's end, for the last stretch).
struct TaskWorkWindow: Hashable, Sendable {
    let from: Date?
    let to: Date?
    let isLast: Bool

    static let wholeRun = TaskWorkWindow(from: nil, to: nil, isLast: true)

    func contains(_ time: Date) -> Bool {
        (from.map { time >= $0 } ?? true) && (to.map { time < $0 } ?? true)
    }

    /// The outline's top-level steps that started in this window, and the time it spans.
    func slice(_ outline: AgentExecutionOutline) -> (durationMs: Int, steps: [AgentExecutionOutlineStep]) {
        let origin = outline.startedAt
        let starts = Dictionary(outline.steps.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        let steps = outline.steps.filter { step in
            contains(origin.addingTimeInterval(Double(rootStart(of: step, in: starts)) / 1_000))
        }
        let runEnd = origin.addingTimeInterval(Double(outline.durationMs) / 1_000)
        let start = max(origin, from ?? origin)
        let end = max(start, min(runEnd, to ?? runEnd))
        return (Int((end.timeIntervalSince(start) * 1_000).rounded()), steps)
    }

    /// The journal's top-level calls and thoughts that started in this window.
    func slice(tools: [ExecutionJournalTool], reasoning: [ExecutionJournalReasoning]) -> (
        tools: [ExecutionJournalTool], reasoning: [ExecutionJournalReasoning]
    ) {
        (
            tools.filter { $0.parentToolCallID == nil && contains($0.startedAt) },
            reasoning.filter { contains($0.startedAt) }
        )
    }

    private func rootStart(of step: AgentExecutionOutlineStep, in steps: [String: AgentExecutionOutlineStep]) -> Int {
        var current = step
        var seen: Set<String> = [step.id]
        while let parentID = current.parentID, let parent = steps[parentID], seen.insert(parentID).inserted {
            current = parent
        }
        return current.startOffsetMs
    }
}
