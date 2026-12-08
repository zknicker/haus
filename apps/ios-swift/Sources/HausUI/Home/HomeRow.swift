import SwiftUI

/// A plain 60pt list row: a lead in the shared ``ListLead`` column, a 17pt
/// title over a 15pt muted line, and a trailing time with the unread dot.
struct HomeRow: View {
    let row: HomeRowPresentation
    let now: Date

    @ScaledMetric(relativeTo: .body) private var discSide: CGFloat = 15
    @ScaledMetric(relativeTo: .subheadline) private var denseMark = HausDensity.listAvatar
    @ScaledMetric(relativeTo: .subheadline) private var denseDisc = HausDensity.taskDisc
    @Environment(\.isDenseList) private var isDense

    var body: some View {
        if isDense { denseRow } else { regularRow }
    }

    /// The desktop sidebar's row: the mark, the name, and the unread dot, on
    /// one line. What the row last said and when stay in the detail.
    private var denseRow: some View {
        DenseListRow(title: row.title, isUnread: row.isUnread) {
            denseLead
        } trailing: {
            DenseListTrailing(isUnread: row.isUnread)
        }
        .accessibilityElement(children: .combine)
        .accessibilityValue(row.isUnread ? "Unread, \(row.meta(now: now))" : row.meta(now: now))
    }

    @ViewBuilder
    private var denseLead: some View {
        switch row.lead {
        case .captain(let captain):
            CaptainFaceMark(captain: captain, side: denseMark)
        case .person(let name, let avatarURL):
            AvatarView(name: name, url: avatarURL, size: denseMark)
        case .project(let appearance):
            ChannelIconBox(appearance: appearance, size: denseMark, glyphSize: denseMark * 2 / 3)
        case .task(let state):
            TaskActivityDisc(state: state, size: denseDisc, surface: HausPlatformColor.canvas)
        }
    }

    private var regularRow: some View {
        HStack(alignment: .top, spacing: 0) {
            lead.listLeadSlot()
            VStack(alignment: .leading, spacing: 3) {
                Text(row.title)
                    .font(.body)
                    .foregroundStyle(HausPlatformColor.ink)
                    .lineLimit(1)
                meta
            }
            Spacer(minLength: 12)
            ListTrailing(time: row.trailingTime(now: now), isUnread: row.isUnread)
        }
        .padding(.vertical, 8)
        .frame(minHeight: 60, alignment: .top)
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
        .accessibilityValue(row.isUnread ? "Unread" : "")
    }

    @ViewBuilder
    private var lead: some View {
        switch row.lead {
        case .captain(let captain):
            CaptainFaceMark(captain: captain, side: ListLead.markSide)
        case .person(let name, let avatarURL):
            AvatarView(name: name, url: avatarURL, size: ListLead.markSide)
        case .project(let appearance):
            ChannelIconBox(appearance: appearance, size: ListLead.markSide)
        case .task(let state):
            TaskActivityDisc(state: state, size: discSide, surface: HausPlatformColor.canvas)
        }
    }

    private var meta: some View {
        HStack(spacing: 6) {
            if let captain = row.metaCaptain {
                CaptainFaceMark(captain: captain, side: 16)
            }
            Text(row.meta(now: now))
                .lineLimit(1)
        }
        .font(.subheadline)
        .foregroundStyle(HausPlatformColor.mutedInk)
    }

}

/// The 9pt Haus-blue dot that marks something unread. Never a count.
struct ListUnreadDot: View {
    var body: some View {
        Circle()
            .fill(HausPlatformColor.accent)
            .frame(width: 9, height: 9)
            .accessibilityHidden(true)
    }
}
