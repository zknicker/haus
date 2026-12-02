import SwiftUI

/// Skip asks why, so the asker learns: one tap for the common reasons, and
/// optional words. Skip closes the Decision with that reason.
struct DecisionSkipSheet: View {
    let decision: DecisionPresentation
    let onSkip: (DecisionSkipReason?, String) -> Void

    @State private var reason: DecisionSkipReason?
    @State private var note = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            VStack(alignment: .leading, spacing: 4) {
                Text("Why didn't this need you?")
                    .font(HausFont.font(size: 20, weight: .semibold))
                    .foregroundStyle(HausPlatformColor.ink)
                Text("\(decision.author.captainName) uses this to ask better next time.")
                    .hausFont(.denseListSubtitle)
                    .foregroundStyle(HausPlatformColor.mutedInk)
            }
            FlowReasons(selection: $reason)
            TextField("Add a note (optional)", text: $note, axis: .vertical)
                .hausFont(.densePrompt)
                .lineLimit(1...3)
                .padding(12)
                .background(HausPlatformColor.fill, in: .rect(cornerRadius: HausDensity.radiusSmall, style: .continuous))
            Button { onSkip(reason, note) } label: {
                Text("Skip")
                    .hausFont(.denseOption)
                    .frame(maxWidth: .infinity, minHeight: 44)
            }
            .buttonStyle(.glassProminent)
            .disabled(reason == nil && note.isEmpty)
        }
        .padding(20)
        .presentationDetents([.height(340)])
        .presentationDragIndicator(.visible)
    }
}

/// The four reasons as two rows of selectable capsules.
private struct FlowReasons: View {
    @Binding var selection: DecisionSkipReason?

    var body: some View {
        let reasons = DecisionSkipReason.allCases
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) { ForEach(reasons.prefix(2), id: \.self, content: chip) }
            HStack(spacing: 8) { ForEach(reasons.suffix(2), id: \.self, content: chip) }
        }
    }

    private func chip(_ reason: DecisionSkipReason) -> some View {
        FilterChip(reason.rawValue, isSelected: selection == reason) {
            selection = selection == reason ? nil : reason
        }
    }
}
