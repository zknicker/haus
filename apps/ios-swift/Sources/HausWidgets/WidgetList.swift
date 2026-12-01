import SwiftUI
import WidgetKit

/// A list widget's header: the glassy ghost, the title, and how many there are.
struct WidgetListHeader: View {
    let title: String
    let count: String

    var body: some View {
        HStack(spacing: 6) {
            WidgetGlassGhost(height: 15)
            Text(title)
                .font(HausFont.font(size: 13, weight: .semibold))
            Spacer(minLength: 4)
            Text(count)
                .font(HausFont.font(size: 12, weight: .medium))
                .monospacedDigit()
                .foregroundStyle(HausPlatformColor.mutedInk)
        }
        .frame(height: 16)
    }
}

/// Rows split by hairlines, each in an equal share of the height.
struct WidgetRowList<Item: Identifiable, Row: View>: View {
    let rows: [Item]
    let rowHeight: CGFloat
    @ViewBuilder let content: (Item) -> Row

    var body: some View {
        VStack(spacing: 0) {
            ForEach(Array(rows.enumerated()), id: \.element.id) { index, row in
                if index > 0 {
                    HausPlatformColor.hairline.frame(height: 0.5)
                }
                content(row).frame(height: rowHeight)
            }
        }
    }
}

/// A row's chip: a short semibold word on a tinted capsule. The word carries
/// the meaning, so it still reads when a tinted or clear Home Screen takes the
/// color away.
struct WidgetChip: View {
    let text: String
    let tint: Color
    let ground: Color

    var body: some View {
        Text(text)
            .font(HausFont.font(size: 10.5, weight: .semibold))
            .foregroundStyle(tint)
            .padding(.horizontal, 7)
            .frame(height: 18)
            .background(ground, in: .capsule)
            .widgetAccentable()
    }
}

/// Nothing to list: the glassy ghost and one calm line.
struct WidgetCalmView: View {
    let title: String

    var body: some View {
        VStack(spacing: 8) {
            WidgetGlassGhost(height: 36)
            Text(title)
                .font(HausFont.font(size: 13, weight: .semibold))
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}
