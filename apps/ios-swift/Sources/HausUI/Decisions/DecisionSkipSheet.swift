import SwiftUI

/// Skip asks one thing so the Captain learns: why this didn't need the
/// person. Hide closes the decision with that reason.
struct DecisionSkipSheet: View {
    let decision: DecisionPresentation
    let onHide: (String) -> Void

    @State private var reason = ""
    @FocusState private var isFocused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Why didn't this need you?")
                .hausFont(.denseDetailTitle)
                .foregroundStyle(HausPlatformColor.ink)
            TextField("Tell \(decision.author.captainName)", text: $reason, axis: .vertical)
                .hausFont(.densePrompt)
                .lineLimit(2...4)
                .focused($isFocused)
                .padding(12)
                .background(HausPlatformColor.fill, in: .rect(cornerRadius: HausDensity.radiusSmall, style: .continuous))
            Button { onHide(reason) } label: {
                Text("Hide")
                    .hausFont(.denseOption)
                    .frame(maxWidth: .infinity, minHeight: 44)
            }
            .buttonStyle(.glassProminent)
        }
        .padding(20)
        .presentationDetents([.height(230)])
        .presentationDragIndicator(.visible)
        .onAppear { isFocused = true }
    }
}
