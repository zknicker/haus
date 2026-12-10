import SwiftUI

/// A Project as one Home row: its tinted tile, its name, its open Task count,
/// when it last moved, and the unread dot.
struct ProjectRow: View {
    let row: ProjectRowPresentation
    let now: Date

    @ScaledMetric(relativeTo: .subheadline) private var denseMark = HausDensity.listAvatar
    @Environment(\.isDenseList) private var isDense

    var body: some View {
        Group {
            if isDense { denseRow } else { regularRow }
        }
        .accessibilityElement(children: .combine)
        .accessibilityValue(row.isUnread ? "Unread" : "")
    }

    /// The desktop sidebar's Project row: the Project's icon on its colored
    /// tile, the name, and the unread dot, on one line.
    private var denseRow: some View {
        DenseListRow(title: row.name, isUnread: row.isUnread) {
            ChannelIconBox(appearance: row.appearance, size: denseMark, glyphSize: denseMark * 2 / 3)
        } trailing: {
            DenseListTrailing(isUnread: row.isUnread)
        }
    }

    /// One line: the tile, the name, then its open Task count and when it
    /// last moved.
    private var regularRow: some View {
        HomeListRow(title: row.name, isUnread: row.isUnread) {
            ChannelIconBox(appearance: row.appearance, size: HomeListMetrics.markSide)
        } trailing: {
            if let badge = row.openTaskBadge {
                HStack(spacing: Self.badgeGap) {
                    Image(systemName: "circle.dashed").imageScale(.small)
                    Text(badge)
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(row.openTasksDescription ?? "")
            }
            if let time {
                Text(time)
            }
        }
    }

    private var time: String? {
        row.lastActivityAt.map { HausCompactRelativeTime.label(for: $0, now: now) }
    }

    private static let badgeGap: CGFloat = 3
}

/// A person's DM in the People section.
struct PersonRow: View {
    let row: PersonRowPresentation

    @ScaledMetric(relativeTo: .subheadline) private var denseMark = HausDensity.listAvatar
    @Environment(\.isDenseList) private var isDense

    var body: some View {
        Group {
            if isDense {
                DenseListRow(title: row.name, isUnread: row.isUnread) {
                    AvatarView(name: row.name, url: row.avatarURL, size: denseMark)
                } trailing: {
                    DenseListTrailing(time: nil, isUnread: row.isUnread)
                }
            } else {
                regularRow
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityValue(row.isUnread ? "Unread" : "")
    }

    private var regularRow: some View {
        HomeListRow(title: row.name, isUnread: row.isUnread) {
            AvatarView(name: row.name, url: row.avatarURL, size: HomeListMetrics.markSide)
        } trailing: {
            Text("DM")
        }
    }
}
