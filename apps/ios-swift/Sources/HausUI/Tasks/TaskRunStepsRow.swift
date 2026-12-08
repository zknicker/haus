import HausModels
import SwiftUI

/// One run's steps above the prose it wrote in a Task chat (desktop's
/// `TaskRunSteps`). A settled run folds to its summary line and opens on a tap;
/// a live run stays open with its newest step shimmering.
struct TaskRunStepsRow: View {
    let run: TaskRun
    let outline: AgentExecutionOutline?
    /// The live run's journal; ignored unless it is this run's.
    let journal: AgentExecutionJournal?
    let isExpanded: Bool
    let onToggle: () -> Void

    var body: some View {
        let steps = self.steps
        let summary = summary(stepCount: steps?.count)
        if !summary.isEmpty {
            VStack(alignment: .leading, spacing: 4) {
                Button(action: onToggle) {
                    header(summary, opens: steps?.isEmpty == false && !run.isRunning)
                }
                .buttonStyle(.plain)
                .disabled(run.isRunning || steps?.isEmpty != false)
                .accessibilityValue(isOpen ? "Expanded" : "Collapsed")
                if isOpen, let steps, !steps.isEmpty {
                    stepList(steps)
                        .transition(.opacity)
                }
            }
            .frame(maxWidth: TranscriptBubbleMetrics.maxWidth, alignment: .leading)
        }
    }

    private var isOpen: Bool { run.isRunning || isExpanded }

    private var steps: [TurnStep]? {
        if run.isRunning {
            return journal.flatMap { $0.runID == run.runID ? TurnJournalSteps.steps($0) : nil }
        }
        return outline.map(TurnJournalSteps.steps)
    }

    private func summary(stepCount: Int?) -> TaskRunSummary {
        run.isRunning
            ? TaskRunSummary(phase: .running, stepCount: stepCount, duration: nil)
            : TaskRunSummary(run: run, outline: outline)
    }

    private func header(_ summary: TaskRunSummary, opens: Bool) -> some View {
        HStack(spacing: 6) {
            if summary.isFailure {
                Image(systemName: "xmark.circle")
                    .foregroundStyle(HausPlatformColor.critical)
                    .accessibilityHidden(true)
            } else if run.phase == .interrupted {
                Image(systemName: "stop.circle")
                    .accessibilityHidden(true)
            }
            Text(summary.text)
                .monospacedDigit()
                .lineLimit(1)
                .liveShimmer(run.isRunning)
            if opens {
                Image(systemName: "chevron.right")
                    .imageScale(.small)
                    .rotationEffect(.degrees(isExpanded ? 90 : 0))
                    .accessibilityHidden(true)
            }
        }
        .hausFont(.metadata)
        .foregroundStyle(HausPlatformColor.mutedInk)
        .frame(minHeight: 24)
        .contentShape(.rect)
    }

    private func stepList(_ steps: [TurnStep]) -> some View {
        let currentID = steps.last(where: \.isRunning)?.id
        return VStack(alignment: .leading, spacing: 2) {
            ForEach(steps) { step in
                Text(step.label)
                    .hausFont(.metadata)
                    .foregroundStyle(stepInk(step, isCurrent: step.id == currentID))
                    .lineLimit(1)
                    .truncationMode(.middle)
                    .liveShimmer(step.id == currentID)
                    .frame(minHeight: 22, alignment: .leading)
                    .accessibilityValue(step.isFailed ? "Failed" : step.isRunning ? "In progress" : "")
            }
        }
        .padding(.leading, 10)
        .overlay(alignment: .leading) { HausRule(axis: .vertical) }
    }

    private func stepInk(_ step: TurnStep, isCurrent: Bool) -> Color {
        if step.isFailed { return HausPlatformColor.critical }
        return isCurrent ? HausPlatformColor.ink : HausPlatformColor.mutedInk
    }
}
