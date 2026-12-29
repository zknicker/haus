import HausModels
import SwiftUI

/// One stretch of a Task agent's work above the prose it led to, desktop's
/// `TaskWorkStretchRow`: "Worked for 1m 4s · read 3 files, ran 2 commands"
/// folds open to the stretch's steps, and a thought or a call with more to
/// say folds open again under its step. A live stretch shimmers its current
/// step in the line and opens like any other.
struct TaskWorkStretchRow: View {
    let stretch: TaskWorkStretch
    let outline: AgentExecutionOutline?
    /// This run's journal: the live one, or a settled one read once opened.
    let journal: AgentExecutionJournal?
    let isExpanded: Bool
    let expandedStepIDs: Set<String>
    let onToggle: () -> Void
    let onToggleStep: (String) -> Void

    var body: some View {
        if let summary = TaskWorkStretchRow.summary(stretch: stretch, outline: outline, journal: journal), !summary.isQuiet {
            VStack(alignment: .leading, spacing: 6) {
                if summary.workCount == 0, summary.phase != .running {
                    Text(summary.line.text)
                        .hausFont(.chrome)
                        .foregroundStyle(HausPlatformColor.mutedInk)
                        .monospacedDigit()
                        .lineLimit(1)
                } else {
                    Button(action: onToggle) { header(summary) }
                        .buttonStyle(.pressableRow(cornerRadius: HausDensity.radiusSmall))
                        .accessibilityValue(isExpanded ? "Expanded" : "Collapsed")
                    if isExpanded {
                        stepList
                    }
                }
            }
            .frame(maxWidth: TranscriptBubbleMetrics.maxWidth, alignment: .leading)
        }
    }

    /// The stretch's line: its outline once the run settles, else its journal.
    static func summary(
        stretch: TaskWorkStretch,
        outline: AgentExecutionOutline?,
        journal: AgentExecutionJournal?,
        now: Date = .now
    ) -> TaskWorkSummary? {
        let phase = stretch.window.isLast ? stretch.run.phase : .completed
        if !stretch.run.isRunning, let outline {
            return TaskWorkSummary(outline: outline, window: stretch.window, phase: phase)
        }
        if let journal {
            return TaskWorkSummary(journal: journal, window: stretch.window, phase: phase, now: now)
        }
        return stretch.run.isRunning && stretch.window.isLast ? TaskWorkSummary(phase: .running) : nil
    }

    private var steps: [TurnStep]? {
        Self.steps(stretch: stretch, outline: outline, journal: journal)
    }

    static func steps(
        stretch: TaskWorkStretch,
        outline: AgentExecutionOutline?,
        journal: AgentExecutionJournal?
    ) -> [TurnStep]? {
        if let journal { return TurnJournalSteps.steps(journal, window: stretch.window) }
        return outline.map { TurnJournalSteps.steps($0, window: stretch.window) }
    }

    private func header(_ summary: TaskWorkSummary) -> some View {
        let line = summary.line
        let isLive = summary.phase == .running
        return HStack(spacing: 6) {
            if summary.isFailure {
                Image(systemName: "xmark.circle")
                    .foregroundStyle(HausPlatformColor.critical)
                    .accessibilityHidden(true)
            } else if summary.phase == .interrupted {
                Image(systemName: "stop.circle")
                    .accessibilityHidden(true)
            }
            Text(line.text)
                .monospacedDigit()
                .lineLimit(1)
                .liveShimmer(isLive)
            Image(systemName: "chevron.right")
                .imageScale(.small)
                .rotationEffect(.degrees(isExpanded ? 90 : 0))
                .animation(.snappy(duration: 0.2), value: isExpanded)
                .accessibilityHidden(true)
        }
        .hausFont(.chrome)
        .foregroundStyle(HausPlatformColor.mutedInk)
        .frame(minHeight: 28)
        .contentShape(.rect)
    }

    @ViewBuilder
    private var stepList: some View {
        if let steps {
            VStack(alignment: .leading, spacing: 0) {
                ForEach(steps) { step in
                    TaskWorkStepRow(
                        step: step,
                        isExpanded: expandedStepIDs.contains(step.id),
                        onToggle: { onToggleStep(step.id) }
                    )
                }
            }
            .padding(.leading, 4)
        } else {
            ProgressView()
                .controlSize(.small)
                .frame(minHeight: 28)
                .accessibilityLabel("Loading steps")
        }
    }
}

/// One step of an open stretch: its mark, what it did, and, for a thought or
/// a call with a body, the body folded under it.
private struct TaskWorkStepRow: View {
    let step: TurnStep
    let isExpanded: Bool
    let onToggle: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            if step.detail == nil {
                label
            } else {
                Button(action: onToggle) { label }
                    .buttonStyle(.pressableRow(cornerRadius: HausDensity.radiusSmall))
                    .accessibilityValue(isExpanded ? "Expanded" : "Collapsed")
            }
            if isExpanded, let detail = step.detail {
                VStack(alignment: .leading, spacing: 4) {
                    detailBody(detail.body)
                        .foregroundStyle(HausPlatformColor.mutedInk)
                        .textSelection(.enabled)
                    if let caption = detail.caption {
                        Text(caption)
                            .hausFont(.metadata)
                            .foregroundStyle(HausPlatformColor.faintInk)
                    }
                }
                .padding(.leading, 24)
                .padding(.bottom, 6)
            }
        }
    }

    private var label: some View {
        HStack(spacing: 8) {
            Image(systemName: step.isFailed ? "xmark.circle" : step.mark.systemImage)
                .font(.system(size: 12, weight: .medium))
                .foregroundStyle(step.isFailed ? HausPlatformColor.critical : HausPlatformColor.mutedInk)
                .frame(width: 16)
                .accessibilityHidden(true)
            Text(step.label)
                .foregroundStyle(step.isRunning ? HausPlatformColor.ink : HausPlatformColor.mutedInk)
                .lineLimit(1)
                .truncationMode(.middle)
                .liveShimmer(step.isRunning)
                .accessibilityValue(step.isFailed ? "Failed" : step.isRunning ? "In progress" : "")
            if step.detail != nil {
                Image(systemName: "chevron.right")
                    .imageScale(.small)
                    .foregroundStyle(HausPlatformColor.mutedInk)
                    .rotationEffect(.degrees(isExpanded ? 90 : 0))
                    .animation(.snappy(duration: 0.2), value: isExpanded)
                    .accessibilityHidden(true)
            }
        }
        .hausFont(.metadata)
        .frame(minHeight: 26, alignment: .leading)
        .contentShape(.rect)
    }

    /// A thought reads as prose; a command or a result as code.
    @ViewBuilder
    private func detailBody(_ body: String) -> some View {
        if step.mark == .thought {
            Text(body).hausFont(.metadata)
        } else {
            Text(body).font(.system(.caption, design: .monospaced))
        }
    }
}
