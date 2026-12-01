import HausModels
import SwiftUI
import WidgetKit

/// Decisions on the Lock Screen: the top question inline
/// with a glyph, its Captain in the circle, and the top three in the
/// rectangle.
struct DecisionsAccessoryView: View {
    let entry: DecisionsEntry

    @Environment(\.widgetFamily) private var family

    var body: some View {
        if let snapshot = entry.snapshot, let top = snapshot.decisions.first {
            decisions(snapshot, top: top)
                .widgetURL(snapshot.link(top))
        } else {
            calm
        }
    }

    @ViewBuilder
    private func decisions(_ snapshot: DecisionsSnapshot, top: DecisionCard) -> some View {
        switch family {
        case .accessoryInline:
            Label {
                Text(top.question)
            } icon: {
                Image(systemName: "smallcircle.filled.circle")
            }
        case .accessoryCircular:
            entry.face(top, status: .needsYou, side: 40)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(top.question)
        default:
            VStack(alignment: .leading, spacing: 4) {
                ForEach(snapshot.decisions.prefix(3)) { card in
                    HStack(spacing: 6) {
                        entry.face(card, side: 15)
                        Text(card.question)
                            .font(HausFont.font(size: 13, weight: .semibold))
                            .lineLimit(1)
                    }
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(card.question)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    @ViewBuilder
    private var calm: some View {
        switch family {
        case .accessoryInline:
            Text("Nothing needs you")
        case .accessoryCircular:
            WidgetGhost(height: 28)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .accessibilityLabel("Nothing needs you")
        default:
            HStack(spacing: 8) {
                WidgetGhost(height: 22)
                Text("Nothing needs you")
                    .font(HausFont.font(size: 13, weight: .semibold))
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}
