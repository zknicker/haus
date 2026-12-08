import SwiftUI

/// A resolved Decision as an ordinary message (the App's `ResolvedDecision`):
/// the question, then a muted line with the answer and who settled it. A
/// picked option shows only here; its answer reply leaves the transcript.
struct ResolvedDecision: View {
    let card: DecisionCardPresentation
    let resolution: DecisionResolution

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(card.question)
                .hausFont(.chromeEmphasized)
                .foregroundStyle(HausPlatformColor.ink)
                .fixedSize(horizontal: false, vertical: true)
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Image(systemName: symbol)
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(isAnswered ? HausPlatformColor.positive : HausPlatformColor.mutedInk)
                Text(resolution.line)
                    .hausFont(.metadata)
                    .foregroundStyle(HausPlatformColor.mutedInk)
                    .lineLimit(1)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Decision: \(card.question). \(resolution.line)")
    }

    private var isAnswered: Bool {
        if case .answered = card.state { true } else { false }
    }

    private var symbol: String {
        switch card.state {
        case .answered: "checkmark"
        case .withdrawn: "arrow.uturn.backward"
        case .open, .closed: "xmark"
        }
    }
}
