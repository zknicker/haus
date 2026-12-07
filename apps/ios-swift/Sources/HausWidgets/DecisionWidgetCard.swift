import HausModels
import SwiftUI
import WidgetKit

/// One open decision on one line: the Captain's face, a crew's
/// carrying the working badge, the question on one line, then on wider sizes
/// a chip when the decision has a deadline, and the age.
struct DecisionWidgetRow: View {
    let card: DecisionCard
    let entry: DecisionsEntry
    let faceSide: CGFloat
    let titleSize: CGFloat
    let showsFacts: Bool

    var body: some View {
        HStack(spacing: 9) {
            entry.face(card, side: faceSide)
            Text(card.question)
                .font(HausFont.font(size: titleSize, weight: .medium))
                .lineLimit(1)
                .frame(maxWidth: .infinity, alignment: .leading)
            if showsFacts {
                if let due = card.due {
                    let tint = card.isPastDue ? HausPlatformColor.critical : HausPlatformColor.caution
                    WidgetChip(text: due, tint: tint, ground: tint.opacity(0.17))
                }
                Text(HausCompactRelativeTime.label(for: card.createdAt, now: entry.date))
                    .font(HausFont.font(size: 11, weight: .regular))
                    .monospacedDigit()
                    .foregroundStyle(HausPlatformColor.faintInk)
                    .frame(minWidth: 22, alignment: .trailing)
            }
        }
        .frame(maxHeight: .infinity)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(card.question)
        .accessibilityValue([card.asker, card.due].compactMap { $0 }.joined(separator: ", "))
    }
}
