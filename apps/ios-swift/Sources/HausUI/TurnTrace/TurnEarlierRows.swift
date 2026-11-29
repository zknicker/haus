import HausModels
import SwiftUI

/// Settled turns in the Task pane: a sentence-case label, then one 42 pt
/// tonal row per turn with its outcome, its time and a chevron.
struct TurnEarlierRows: View {
    let turns: [AgentTurn]
    let onOpen: (AgentTurn) -> Void

    @ScaledMetric(relativeTo: .footnote) private var rowHeight = HausDensity.taskActivityRow

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("Earlier")
                .hausFont(.denseSectionLabel)
                .foregroundStyle(HausPlatformColor.mutedInk)
                .padding(.bottom, 2)
                .accessibilityAddTraits(.isHeader)
            ForEach(turns, id: \.id) { turn in
                Button { onOpen(turn) } label: { row(turn) }
                    .buttonStyle(.pressableRow(cornerRadius: HausDensity.radiusSmall))
            }
        }
    }

    private func row(_ turn: AgentTurn) -> some View {
        HStack(spacing: 8) {
            Text(TurnDetailsCopy.settled(turn))
                .hausFont(.denseStatus)
                .foregroundStyle(turn.status == .failed ? HausPlatformColor.critical : HausPlatformColor.ink)
                .lineLimit(1)
            Spacer(minLength: 8)
            Text(TurnDetailsCopy.when(turn.endedAt))
                .hausFont(.denseMetadata)
                .monospacedDigit()
                .foregroundStyle(HausPlatformColor.faintInk)
                .lineLimit(1)
            Image(systemName: "chevron.right")
                .font(.caption2.weight(.semibold))
                .foregroundStyle(HausPlatformColor.faintInk)
                .accessibilityHidden(true)
        }
        .padding(.horizontal, 12)
        .frame(maxWidth: .infinity, minHeight: rowHeight)
        .background(DenseCardSurface())
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }
}

extension EnvironmentValues {
    /// True in the Task pane, whose settled turns draw as dense rows.
    @Entry var denseTurnRows = false
}
