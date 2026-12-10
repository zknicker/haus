import SwiftUI

/// Home's one spacing system on a phone, the desktop sidebar's one-line rows
/// at touch size: every row the same height, every mark the same size in one
/// leading column so titles line up across sections, and section labels with a
/// clear break above and a tight gap to their first row. The trailing edge is
/// rigid columns: the unread dot's slot at the margin, always reserved, then a
/// time slot as wide as the widest relative time, right-aligned, then each
/// kind's meta. Every trailing control's trailing edge meets the dot slot's.
/// Sizes are the default text size's and grow with Dynamic Type.
enum HomeListMetrics {
    static let rowHeight = HausDensity.hitTarget
    static let markSide: CGFloat = 26
    /// A ring reads larger than a filled tile, so it draws smaller to look equal.
    static let ringSide: CGFloat = 24
    static let leadGap: CGFloat = 12
    static let trailingGap: CGFloat = 12
    static let trailingSpacing: CGFloat = 8
    static let metaMark: CGFloat = 20
    static let unreadSlot = ListUnreadDot.side
    /// The widest relative times; the time slot is as wide as the widest.
    static let timeTemplates = ["59m", "23h", "now"]
    static let sectionBreak: CGFloat = 20
    static let sectionLabelGap: CGFloat = 0

    static func ring(forMark side: CGFloat) -> CGFloat {
        side * ringSide / markSide
    }
}

/// A Home row on a phone: the mark, the title, and the trailing columns of
/// meta, time and the unread slot, on one line. `lead` gets the mark's side at
/// the current text size.
struct HomeListRow<Lead: View, Meta: View>: View {
    let title: String
    let isUnread: Bool
    let time: String?
    let lead: (CGFloat) -> Lead
    let meta: Meta

    @ScaledMetric(relativeTo: .body) private var rowHeight = HomeListMetrics.rowHeight
    @ScaledMetric(relativeTo: .body) private var markSide = HomeListMetrics.markSide

    init(
        title: String,
        isUnread: Bool,
        time: String? = nil,
        @ViewBuilder lead: @escaping (CGFloat) -> Lead,
        @ViewBuilder meta: () -> Meta
    ) {
        self.title = title
        self.isUnread = isUnread
        self.time = time
        self.lead = lead
        self.meta = meta()
    }

    var body: some View {
        HStack(spacing: 0) {
            lead(markSide)
                .frame(width: markSide, height: markSide)
                .padding(.trailing, HomeListMetrics.leadGap)
            Text(title)
                .font(.body)
                .foregroundStyle(HausPlatformColor.ink)
                .lineLimit(1)
            Spacer(minLength: HomeListMetrics.trailingGap)
            HStack(spacing: HomeListMetrics.trailingSpacing) {
                meta
                timeSlot
                ListUnreadDot()
                    .opacity(isUnread ? 1 : 0)
                    .frame(width: HomeListMetrics.unreadSlot)
            }
            .font(.subheadline)
            .foregroundStyle(HausPlatformColor.mutedInk)
            .monospacedDigit()
        }
        .frame(minHeight: rowHeight)
        .contentShape(.rect)
    }

    private var timeSlot: some View {
        ZStack(alignment: .trailing) {
            ForEach(HomeListMetrics.timeTemplates, id: \.self) { Text($0).hidden() }
            Text(time ?? "")
        }
        .accessibilityHidden(time == nil)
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
