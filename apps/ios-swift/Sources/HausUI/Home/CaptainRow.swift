import SwiftUI

/// An unpinned Captain as a row (`captain-rows.tsx`): its avatar, its name,
/// and the unread dot, on one line. The dense list column draws the desktop
/// sidebar's 24 pt mark and 14 pt label; a phone draws the People row's
/// anatomy.
struct CaptainRow: View {
    let tile: CaptainTilePresentation

    @Environment(\.isDenseList) private var isDense
    @ScaledMetric(relativeTo: .subheadline) private var denseMark = HausDensity.listAvatar

    var body: some View {
        if isDense {
            DenseListRow(title: tile.captain.name, isUnread: tile.isUnread) {
                CaptainFaceMark(captain: tile.captain, side: denseMark, isWorking: tile.isWorking)
            } trailing: {
                DenseListTrailing(isUnread: tile.isUnread)
            }
        } else {
            regularRow
        }
    }

    private var regularRow: some View {
        HStack(spacing: 0) {
            CaptainFaceMark(captain: tile.captain, side: ListLead.markSide, isWorking: tile.isWorking)
                .frame(width: ListLead.width, alignment: .leading)
            Text(tile.captain.name)
                .hausFont(.reading)
                .foregroundStyle(HausPlatformColor.ink)
                .lineLimit(1)
            Spacer(minLength: 12)
            ListUnreadDot().opacity(tile.isUnread ? 1 : 0)
        }
        .frame(minHeight: 52)
        .contentShape(.rect)
    }
}
