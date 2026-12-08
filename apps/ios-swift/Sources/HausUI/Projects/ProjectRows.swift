import SwiftUI

/// A Project as a plain 60pt row: its tinted tile in the shared ``ListLead``
/// column, its name over its Captains and open Task count, and when it last
/// moved with the unread dot. The dense list column draws it at 50 pt.
struct ProjectRow: View {
    let row: ProjectRowPresentation
    let now: Date

    @ScaledMetric(relativeTo: .subheadline) private var markSide: CGFloat = 16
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

    private var regularRow: some View {
        HStack(alignment: .top, spacing: 0) {
            lead.listLeadSlot()
            VStack(alignment: .leading, spacing: 3) {
                Text(row.name)
                    .font(.body)
                    .foregroundStyle(HausPlatformColor.ink)
                    .lineLimit(1)
                if hasMeta {
                    meta
                        .font(.subheadline)
                        .foregroundStyle(HausPlatformColor.mutedInk)
                }
            }
            Spacer(minLength: 12)
            ListTrailing(time: time, isUnread: row.isUnread)
        }
        .padding(.vertical, 8)
        .frame(minHeight: 60, alignment: .top)
        .contentShape(.rect)
    }

    private var time: String? {
        row.lastActivityAt.map { HausCompactRelativeTime.label(for: $0, now: now) }
    }

    private var lead: some View {
        ChannelIconBox(appearance: row.appearance, size: ListLead.markSide)
    }

    private var marks: [CaptainIdentity] {
        row.isAll ? [] : Array(row.captains.prefix(4))
    }

    private var hasMeta: Bool {
        !marks.isEmpty || row.meta != nil
    }

    private var meta: some View {
        HStack(spacing: 6) {
            if !marks.isEmpty {
                HStack(spacing: 4) {
                    ForEach(marks) { CaptainFaceMark(captain: $0, side: markSide) }
                }
            }
            if let meta = row.meta {
                Text(meta).lineLimit(1)
            }
        }
    }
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
        HStack(alignment: .center, spacing: 0) {
            AvatarView(name: row.name, url: row.avatarURL, size: ListLead.markSide)
                .frame(width: ListLead.width, alignment: .leading)
            Text(row.name)
                .font(.body)
                .foregroundStyle(HausPlatformColor.ink)
                .lineLimit(1)
            Spacer(minLength: 12)
            Text("DM")
                .font(.subheadline)
                .foregroundStyle(HausPlatformColor.mutedInk)
            ListUnreadDot()
                .opacity(row.isUnread ? 1 : 0)
                .padding(.leading, 8)
        }
        .frame(minHeight: 52)
        .contentShape(.rect)
    }
}
