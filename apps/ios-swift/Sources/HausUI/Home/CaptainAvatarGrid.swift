import SwiftUI

/// Home's Captains under stock bars, as the desktop sidebar's `CaptainTiles`
/// draws them: each Captain's 38 pt avatar in a 44 pt cell, no name, as many
/// to a row as fit and spread edge to edge, 2 pt between rows. Unread and
/// working ride on the avatar as its badges; the Captain the detail shows
/// takes the list's selection fill.
struct CaptainAvatarGrid: View {
    let tiles: [CaptainTilePresentation]
    let selectedID: String?
    let actions: CaptainTileActions

    @ScaledMetric(relativeTo: .body) private var cell = HausDensity.captainTile
    @ScaledMetric(relativeTo: .body) private var rowGap = HausDensity.captainTileRowGap

    var body: some View {
        JustifiedColumnsLayout(cell: cell, rowGap: rowGap) {
            ForEach(tiles) { tile in
                CaptainAvatarTile(tile: tile, isSelected: tile.id == selectedID, side: cell, actions: actions)
            }
        }
        .animation(.snappy, value: tiles)
    }
}

/// Equal cells, as many to a row as the width holds, with the leftover width
/// shared between them so the first and last columns meet the edges: CSS
/// `grid-template-columns: repeat(auto-fill, cell)` with `justify-content:
/// space-between`. A short last row keeps the same columns.
struct JustifiedColumnsLayout: Layout {
    let cell: CGFloat
    let rowGap: CGFloat

    /// An unbounded width takes the one that holds every cell in a row.
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let oneRow = CGFloat(max(subviews.count, 1)) * cell
        let width = proposal.width.map { $0.isFinite ? $0 : oneRow } ?? cell
        let rows = (subviews.count + columns(in: width) - 1) / columns(in: width)
        return CGSize(width: width, height: CGFloat(rows) * cell + CGFloat(max(rows - 1, 0)) * rowGap)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let columns = columns(in: bounds.width)
        let gap = columns > 1 ? (bounds.width - CGFloat(columns) * cell) / CGFloat(columns - 1) : 0
        for (index, subview) in subviews.enumerated() {
            let x = bounds.minX + CGFloat(index % columns) * (cell + gap)
            let y = bounds.minY + CGFloat(index / columns) * (cell + rowGap)
            subview.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(width: cell, height: cell))
        }
    }

    func columns(in width: CGFloat) -> Int {
        guard width.isFinite else { return 1 }
        return max(Int((width / cell).rounded(.down)), 1)
    }
}

private struct CaptainAvatarTile: View {
    let tile: CaptainTilePresentation
    let isSelected: Bool
    let side: CGFloat
    let actions: CaptainTileActions

    @ScaledMetric(relativeTo: .body) private var avatar = HausDensity.captainTileAvatar

    var body: some View {
        Button { actions.open(tile.captain) } label: {
            CaptainFaceMark(captain: tile.captain, side: avatar, isWorking: tile.isWorking, isUnread: tile.isUnread)
                .frame(width: side, height: side)
                .listSelection(isSelected)
                .contentShape(.rect)
        }
        .buttonStyle(.pressable)
        .help(tile.captain.name)
        .captainTileMenu(tile, actions: actions)
    }
}
