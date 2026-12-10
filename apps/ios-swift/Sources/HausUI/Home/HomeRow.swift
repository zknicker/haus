import SwiftUI

/// A conversation or Task row on Home, one line at every width.
struct HomeRow: View {
    let row: HomeRowPresentation
    let now: Date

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

    /// One line: the lead, the title, and its Captain and age trailing. A
    /// Task's ring already shows its state, so the state is spoken, not
    /// written.
    private var regularRow: some View {
        HomeListRow(title: row.title, isUnread: row.isUnread) {
            lead
        } trailing: {
            if let captain = row.metaCaptain {
                CaptainFaceMark(captain: captain, side: HomeListMetrics.metaMark)
            }
            if let age = row.age(now: now) {
                Text(age)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityValue(row.isUnread ? "Unread, \(row.meta(now: now))" : row.meta(now: now))
    }

    @ViewBuilder
    private var lead: some View {
        switch row.lead {
        case .captain(let captain):
            CaptainFaceMark(captain: captain, side: HomeListMetrics.markSide)
        case .person(let name, let avatarURL):
            AvatarView(name: name, url: avatarURL, size: HomeListMetrics.markSide)
        case .project(let appearance):
            ChannelIconBox(appearance: appearance, size: HomeListMetrics.markSide)
        case .task(let state):
            TaskActivityDisc(state: state, size: HomeListMetrics.markSide, surface: HausPlatformColor.canvas)
        }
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
