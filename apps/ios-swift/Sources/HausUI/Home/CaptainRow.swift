import SwiftUI

/// A Captain as a row (`captain-rows.tsx`): its avatar, its name, the
/// working dots while it works, and the unread dot, on one line. The dense
/// list column draws the desktop sidebar's 24 pt mark and 14 pt label; a
/// phone draws the People row's anatomy.
struct CaptainRow: View {
    let tile: CaptainTilePresentation

    @Environment(\.isDenseList) private var isDense
    @ScaledMetric(relativeTo: .subheadline) private var denseMark = HausDensity.listAvatar

    var body: some View {
        if isDense {
            DenseListRow(title: tile.captain.name, isUnread: tile.isUnread) {
                CaptainFaceMark(captain: tile.captain, side: denseMark)
            } trailing: {
                HStack(spacing: 4) {
                    working
                    DenseListTrailing(isUnread: tile.isUnread)
                }
            }
        } else {
            regularRow
        }
    }

    private var regularRow: some View {
        HStack(spacing: 0) {
            CaptainFaceMark(captain: tile.captain, side: ListLead.markSide)
                .frame(width: ListLead.width, alignment: .leading)
            Text(tile.captain.name)
                .hausFont(.reading)
                .foregroundStyle(HausPlatformColor.ink)
                .lineLimit(1)
            Spacer(minLength: 12)
            working.padding(.trailing, 8)
            ListUnreadDot().opacity(tile.isUnread ? 1 : 0)
        }
        .frame(minHeight: 52)
        .contentShape(.rect)
    }

    /// The dots pop in from 60% on a spring and shrink out faster, as
    /// desktop's do.
    private var working: some View {
        ZStack {
            if tile.isWorking {
                WorkingDots()
                    .transition(.asymmetric(
                        insertion: .scale(scale: 0.6).combined(with: .opacity)
                            .animation(.spring(response: 0.32, dampingFraction: 0.55)),
                        removal: .scale(scale: 0.6).combined(with: .opacity).animation(.easeOut(duration: 0.16))
                    ))
            }
        }
    }
}
