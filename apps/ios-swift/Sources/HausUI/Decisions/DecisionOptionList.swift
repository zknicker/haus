import SwiftUI

/// The options as large numbered rows. The asker's recommendation is the
/// primary row, accent-filled; the primary style alone marks it.
struct DecisionOptionList: View {
    let options: [String]
    let recommendedIndex: Int
    /// The option whose answer is on its way.
    let sending: Int?
    let onChoose: (Int) -> Void

    var body: some View {
        VStack(spacing: 8) {
            ForEach(Array(options.enumerated()), id: \.offset) { index, option in
                Button { onChoose(index) } label: {
                    DecisionOptionLabel(
                        number: index + 1,
                        title: option,
                        isRecommended: index == recommendedIndex,
                        isSending: sending == index
                    )
                }
                .buttonStyle(.pressable)
                .disabled(sending != nil)
                .accessibilityHint(index == recommendedIndex ? "Recommended" : "")
            }
        }
    }
}

private struct DecisionOptionLabel: View {
    let number: Int
    let title: String
    let isRecommended: Bool
    let isSending: Bool

    @ScaledMetric(relativeTo: .subheadline) private var height: CGFloat = 52

    var body: some View {
        HStack(spacing: 12) {
            Text("\(number)")
                .hausFont(.denseBadge)
                .monospacedDigit()
                .foregroundStyle(isRecommended ? HausPlatformColor.accent : HausPlatformColor.mutedInk)
                .frame(width: 24, height: 24)
                .background(numberGround, in: .circle)
            Text(title)
                .hausFont(isRecommended ? .denseOption : .densePrompt)
                .foregroundStyle(isRecommended ? Color.white : HausPlatformColor.ink)
                .multilineTextAlignment(.leading)
            Spacer(minLength: 8)
            if isSending {
                ProgressView()
                    .controlSize(.small)
                    .tint(isRecommended ? Color.white : HausPlatformColor.mutedInk)
            } else {
                Image(systemName: "arrow.up.right")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(isRecommended ? Color.white.opacity(0.8) : HausPlatformColor.faintInk)
            }
        }
        .padding(.horizontal, 14)
        .frame(maxWidth: .infinity, minHeight: height)
        .background(ground, in: .rect(cornerRadius: HausDensity.radiusLarge, style: .continuous))
        .overlay {
            if !isRecommended {
                RoundedRectangle(cornerRadius: HausDensity.radiusLarge, style: .continuous)
                    .strokeBorder(HausPlatformColor.hairline)
            }
        }
        .contentShape(.rect)
    }

    private var ground: Color {
        isRecommended ? HausPlatformColor.accent : HausPlatformColor.card
    }

    private var numberGround: Color {
        isRecommended ? Color.white : HausPlatformColor.fill
    }
}

extension HausTextRole {
    static let denseOption = HausTextRole(size: 15, weight: .semibold, textStyle: .subheadline)
}
