import Foundation
import HausModels

/// The fold line over a run's steps in a Task chat, desktop's `run-steps-model.ts`
/// and `RunSummary`: "Worked for 1m 4s · 6 steps", "Failed at Ran tests · 3 steps",
/// "Stopped after 2 steps", or a live "Working · 4 steps".
struct TaskRunSummary: Equatable {
    let text: String
    /// Whether "Failed" leads the line, in the danger ink.
    let isFailure: Bool
    /// A completed run with no steps says nothing, so its row is left out.
    let isEmpty: Bool

    init(phase: TaskRun.Phase, stepCount: Int?, duration: String?, failedStep: String? = nil) {
        let steps = stepCount.flatMap { $0 == 0 ? nil : "\($0) \($0 == 1 ? "step" : "steps")" }
        let lead: String
        switch phase {
        case .running:
            lead = Self.join("Working", steps)
        case .failed(let reason):
            lead = Self.join(failedStep.map { "Failed at \($0)" } ?? Self.join("Failed", reason), steps)
        case .interrupted:
            lead = steps.map { "Stopped after \($0)" } ?? "Stopped"
        case .completed:
            lead = steps ?? "No steps"
        }
        let worked = phase == .completed && duration != nil
        if worked, let duration {
            text = stepCount == nil ? "Worked for \(duration)" : "Worked for \(duration) · \(lead)"
        } else {
            text = Self.join(lead, phase == .running ? nil : duration)
        }
        isFailure = if case .failed = phase { true } else { false }
        isEmpty = phase == .completed && stepCount == 0
    }

    /// A settled run, read from its outline when one is stored, else from its turn's span.
    init(run: TaskRun, outline: AgentExecutionOutline?) {
        guard let outline else {
            let duration: String? = if let start = run.startedAt, let end = run.endedAt {
                TraceDuration.elapsed(from: start, to: end)
            } else {
                nil
            }
            self.init(phase: run.phase, stepCount: nil, duration: duration)
            return
        }
        let counted = outline.steps.filter { $0.kind != .subagent }
        let failed = outline.steps.last { $0.status == .failed && $0.depth == 0 }
            ?? counted.last { $0.status == .failed }
        self.init(
            phase: run.phase,
            stepCount: counted.count + (outline.omittedSteps ?? 0),
            duration: TraceDuration.step(milliseconds: outline.durationMs),
            failedStep: failed?.label
        )
    }

    private static func join(_ lead: String, _ rest: String?) -> String {
        rest.map { "\(lead) · \($0)" } ?? lead
    }
}
