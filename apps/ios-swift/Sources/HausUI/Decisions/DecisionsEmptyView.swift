import SwiftUI

/// Nothing waits on the person: the quiet ghost, one line, and the app's
/// "Ask anything" field to start something instead.
struct DecisionsEmptyView: View {
    let onAsk: () -> Void

    @ScaledMetric(relativeTo: .footnote) private var ghost = HausDensity.emptyGhost

    var body: some View {
        VStack(spacing: 10) {
            HausGhost(fill: .solid, size: ghost)
                .foregroundStyle(HausPlatformColor.faintInk.opacity(0.5))
            Text("Nothing needs you")
                .hausFont(.denseDetailTitle)
                .foregroundStyle(HausPlatformColor.ink)
            AskAnythingAccessory(action: onAsk)
                .glassEffect(.regular, in: .capsule)
                .frame(maxWidth: 320)
                .padding(.top, 14)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 60)
    }
}
