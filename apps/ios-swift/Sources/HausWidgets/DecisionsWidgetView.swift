import HausModels
import SwiftUI
import WidgetKit

/// Decisions as a one-line list under the glassy ghost:
/// small is the header and the top three rows with no chip, medium the header
/// and the top four, large and extra large the header, every row, and "All
/// decisions". Decisions get answered in the app; the header and footer open
/// the queue and a row its decision.
struct DecisionsWidgetView: View {
    let entry: DecisionsEntry

    /// The most rows any size shows: large and extra large.
    static let rowLimit = 9

    @Environment(\.widgetFamily) private var family

    var body: some View {
        content.containerBackground(for: .widget) { background }
    }

    @ViewBuilder
    private var content: some View {
        switch family {
        case .accessoryInline, .accessoryCircular, .accessoryRectangular:
            DecisionsAccessoryView(entry: entry)
        default:
            home
        }
    }

    @ViewBuilder
    private var home: some View {
        if let snapshot = entry.snapshot, !snapshot.decisions.isEmpty {
            switch family {
            case .systemSmall:
                small(snapshot)
            case .systemMedium:
                list(snapshot, rows: 4, rowHeight: 27, faceSide: 22)
            default:
                list(snapshot, rows: Self.rowLimit, rowHeight: 32, faceSide: 24)
            }
        } else {
            WidgetCalmView(title: "Nothing needs you")
                .widgetURL(entry.snapshot?.link())
        }
    }

    private func small(_ snapshot: DecisionsSnapshot) -> some View {
        let shown = Array(snapshot.decisions.prefix(3))
        let hidden = snapshot.openCount - shown.count
        return VStack(alignment: .leading, spacing: 6) {
            WidgetListHeader(title: "Decisions", count: "\(snapshot.openCount)")
            WidgetRowList(rows: shown, rowHeight: 28) { card in
                DecisionWidgetRow(card: card, entry: entry, faceSide: 22, titleSize: 12.5, showsFacts: false)
            }
            Spacer(minLength: 0)
            if hidden > 0 {
                Text("+\(hidden) more")
                    .font(HausFont.font(size: 12, weight: .medium))
                    .foregroundStyle(HausPlatformColor.mutedInk)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .widgetURL(shown.first.map { snapshot.link($0) } ?? snapshot.link())
    }

    private func list(_ snapshot: DecisionsSnapshot, rows: Int, rowHeight: CGFloat, faceSide: CGFloat) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Link(destination: snapshot.link()) {
                WidgetListHeader(title: "Decisions", count: "\(snapshot.openCount) need you")
            }
            WidgetRowList(rows: Array(snapshot.decisions.prefix(rows)), rowHeight: rowHeight) { card in
                Link(destination: snapshot.link(card)) {
                    DecisionWidgetRow(card: card, entry: entry, faceSide: faceSide, titleSize: 13, showsFacts: true)
                }
            }
            Spacer(minLength: 0)
            if family != .systemMedium {
                Link(destination: snapshot.link()) {
                    HStack(spacing: 3) {
                        Text("All decisions")
                        Image(systemName: "chevron.right").font(.system(size: 9, weight: .bold))
                    }
                    .font(HausFont.font(size: 12, weight: .medium))
                    .foregroundStyle(HausPlatformColor.mutedInk)
                    .frame(maxWidth: .infinity, alignment: .trailing)
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .widgetURL(snapshot.link())
    }

    @ViewBuilder
    private var background: some View {
        switch family {
        case .accessoryCircular: AccessoryWidgetBackground()
        case .accessoryInline, .accessoryRectangular: Color.clear
        default: HausPlatformColor.card
        }
    }
}
