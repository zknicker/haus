import SwiftUI

/// The options as large numbered rows. The Captain's recommendation is the
/// primary row, accent-filled; the primary style alone marks it.
struct DecisionOptionList: View {
    let options: [DecisionOption]
    let onChoose: (String) -> Void

    var body: some View {
        VStack(spacing: 8) {
            ForEach(Array(options.enumerated()), id: \.offset) { index, option in
                Button { onChoose(option.title) } label: {
                    DecisionOptionLabel(number: index + 1, option: option)
                }
                .buttonStyle(.pressable)
                .accessibilityHint(option.isRecommended ? "Recommended" : "")
            }
        }
    }
}

private struct DecisionOptionLabel: View {
    let number: Int
    let option: DecisionOption

    @ScaledMetric(relativeTo: .subheadline) private var height: CGFloat = 52

    var body: some View {
        HStack(spacing: 12) {
            Text("\(number)")
                .hausFont(.denseBadge)
                .monospacedDigit()
                .foregroundStyle(option.isRecommended ? HausPlatformColor.accent : HausPlatformColor.mutedInk)
                .frame(width: 24, height: 24)
                .background(numberGround, in: .circle)
            Text(option.title)
                .hausFont(option.isRecommended ? .denseOption : .densePrompt)
                .foregroundStyle(option.isRecommended ? Color.white : HausPlatformColor.ink)
                .multilineTextAlignment(.leading)
            Spacer(minLength: 8)
            Image(systemName: "arrow.up.right")
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(option.isRecommended ? Color.white.opacity(0.8) : HausPlatformColor.faintInk)
        }
        .padding(.horizontal, 14)
        .frame(maxWidth: .infinity, minHeight: height)
        .background(ground, in: .rect(cornerRadius: HausDensity.radiusLarge, style: .continuous))
        .overlay {
            if !option.isRecommended {
                RoundedRectangle(cornerRadius: HausDensity.radiusLarge, style: .continuous)
                    .strokeBorder(HausPlatformColor.hairline)
            }
        }
        .contentShape(.rect)
    }

    private var ground: Color {
        option.isRecommended ? HausPlatformColor.accent : HausPlatformColor.card
    }

    private var numberGround: Color {
        option.isRecommended ? Color.white : HausPlatformColor.fill
    }
}

extension HausTextRole {
    static let denseOption = HausTextRole(size: 15, weight: .semibold, textStyle: .subheadline)
}
