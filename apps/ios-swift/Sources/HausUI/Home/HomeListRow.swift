import SwiftUI

/// Home's one spacing system on a phone, the desktop sidebar's one-line rows
/// at touch size: every row the same height, every mark the same size in one
/// leading column so titles line up across sections, and section labels with a
/// clear break above and a tight gap to their first row. The row height is
/// the default text size's and grows with Dynamic Type.
enum HomeListMetrics {
    static let rowHeight = HausDensity.hitTarget
    static let markSide = ListLead.markSide
    static let leadGap: CGFloat = 12
    static let leadWidth = markSide + leadGap
    static let trailingGap: CGFloat = 12
    static let trailingSpacing: CGFloat = 8
    static let metaMark = HausDensity.metaAvatar
    static let sectionBreak: CGFloat = 20
    static let sectionLabelGap: CGFloat = 0
}

/// A Home row on a phone: the mark, the title, and the row's trailing facts
/// before the unread slot, on one line.
struct HomeListRow<Lead: View, Trailing: View>: View {
    let title: String
    let isUnread: Bool
    let lead: Lead
    let trailing: Trailing

    @ScaledMetric(relativeTo: .body) private var rowHeight = HomeListMetrics.rowHeight

    init(
        title: String,
        isUnread: Bool,
        @ViewBuilder lead: () -> Lead,
        @ViewBuilder trailing: () -> Trailing
    ) {
        self.title = title
        self.isUnread = isUnread
        self.lead = lead()
        self.trailing = trailing()
    }

    var body: some View {
        HStack(spacing: 0) {
            lead.frame(width: HomeListMetrics.leadWidth, alignment: .leading)
            Text(title)
                .font(.body)
                .foregroundStyle(HausPlatformColor.ink)
                .lineLimit(1)
            Spacer(minLength: HomeListMetrics.trailingGap)
            HStack(spacing: HomeListMetrics.trailingSpacing) {
                trailing
                ListUnreadDot().opacity(isUnread ? 1 : 0)
            }
            .font(.subheadline)
            .foregroundStyle(HausPlatformColor.mutedInk)
            .monospacedDigit()
        }
        .frame(minHeight: rowHeight)
        .contentShape(.rect)
    }
}

extension View {
    /// A Home section label: the phone's section break above and a tight gap
    /// to its first row; the dense list column keeps the desktop sidebar's.
    func homeSectionLabelRow() -> some View {
        modifier(HomeSectionLabelRow())
    }
}

private struct HomeSectionLabelRow: ViewModifier {
    @Environment(\.isDenseList) private var isDense

    func body(content: Content) -> some View {
        if isDense {
            content.hausSectionLabelRow()
        } else {
            content
                .padding(.top, HomeListMetrics.sectionBreak)
                .padding(.bottom, HomeListMetrics.sectionLabelGap)
                .hausPlainRow()
        }
    }
}
