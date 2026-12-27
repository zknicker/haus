import SwiftUI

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
        HomeListRow(title: row.name, isUnread: row.isUnread) { side in
            AvatarView(name: row.name, url: row.avatarURL, size: side)
        } meta: {
            Text("DM")
        }
    }
}
