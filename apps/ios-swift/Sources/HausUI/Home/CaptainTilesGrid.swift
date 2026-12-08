import SwiftUI

/// What a Captain's tile and row do: open its DM, its Automations, and the
/// viewer's pins and folders. Profile opens through `\.openCaptainProfile`,
/// and Stop through the App's `CaptainStopControl`.
public struct CaptainTileActions {
    let open: (CaptainIdentity) -> Void
    let openAutomations: (CaptainIdentity) -> Void
    let organization: CaptainOrganizationActions

    public init(
        open: @escaping (CaptainIdentity) -> Void,
        openAutomations: @escaping (CaptainIdentity) -> Void,
        organization: CaptainOrganizationActions
    ) {
        self.open = open
        self.openAutomations = openAutomations
        self.organization = organization
    }
}

/// The pinned Captains as the desktop sidebar's tiles (`captain-tiles.tsx`):
/// each avatar on its own with the name under it, start-aligned and evenly
/// spaced. Nothing rests behind a tile; a press and the Captain the detail
/// shows get the rows' quiet plate around the avatar only, concentric to its
/// corner, and the name stays plain below it. The dense list column draws
/// desktop's 48 pt avatar over a 13 pt name; a phone draws 56 pt over 15 pt.
struct CaptainTilesGrid: View {
    let tiles: [CaptainTilePresentation]
    let selectedID: String?
    let menu: CaptainMenuContext

    @Environment(\.isDenseList) private var isDense
    @ScaledMetric(relativeTo: .subheadline) private var denseAvatar: CGFloat = 48
    @ScaledMetric(relativeTo: .body) private var phoneAvatar: CGFloat = 56

    var body: some View {
        let side = min(isDense ? denseAvatar : phoneAvatar, 88)
        CaptainTileFlow(itemWidth: side + Self.plateInset * 2, gap: Self.gap, rowGap: Self.rowGap) {
            ForEach(tiles) { tile in
                CaptainTile(tile: tile, side: side, isSelected: tile.id == selectedID, menu: menu)
            }
        }
        .animation(.snappy, value: tiles)
    }

    /// The plate's padding around the avatar: the rows' mark inset, so the
    /// first avatar starts on the rows' mark edge.
    static let plateInset = HausDensity.rowPadding
    static let gap: CGFloat = 16
    static let rowGap: CGFloat = 8
}

/// Equal-width items left to right with a fixed gap, wrapping to rows
/// `rowGap` apart: CSS `flex-wrap` with `gap`.
struct CaptainTileFlow: Layout {
    let itemWidth: CGFloat
    let gap: CGFloat
    let rowGap: CGFloat

    static func columns(in width: CGFloat, itemWidth: CGFloat, gap: CGFloat) -> Int {
        guard width.isFinite else { return Int.max }
        return max(Int(((width + gap) / (itemWidth + gap)).rounded(.down)), 1)
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let oneRow = CGFloat(subviews.count) * (itemWidth + gap) - gap
        let width = proposal.width.map { $0.isFinite ? $0 : oneRow } ?? oneRow
        let heights = rowHeights(subviews, columns: columns(in: width))
        let height = heights.reduce(0, +) + rowGap * CGFloat(max(heights.count - 1, 0))
        return CGSize(width: width, height: height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let columns = columns(in: bounds.width)
        let heights = rowHeights(subviews, columns: columns)
        var y = bounds.minY
        for (row, start) in stride(from: 0, to: subviews.count, by: columns).enumerated() {
            for (column, subview) in subviews[start..<min(start + columns, subviews.count)].enumerated() {
                subview.place(
                    at: CGPoint(x: bounds.minX + CGFloat(column) * (itemWidth + gap), y: y),
                    proposal: ProposedViewSize(width: itemWidth, height: nil)
                )
            }
            y += heights[row] + rowGap
        }
    }

    private func columns(in width: CGFloat) -> Int {
        Self.columns(in: width, itemWidth: itemWidth, gap: gap)
    }

    private func rowHeights(_ subviews: Subviews, columns: Int) -> [CGFloat] {
        stride(from: 0, to: subviews.count, by: columns).map { start in
            subviews[start..<min(start + columns, subviews.count)]
                .map { $0.sizeThatFits(ProposedViewSize(width: itemWidth, height: nil)).height }
                .max() ?? 0
        }
    }
}

private struct CaptainTile: View {
    let tile: CaptainTilePresentation
    let side: CGFloat
    let isSelected: Bool
    let menu: CaptainMenuContext

    var body: some View {
        Button { menu.actions.open(tile.captain) } label: {
            VStack(spacing: 2) {
                CaptainTilePlate(tile: tile, side: side, isSelected: isSelected)
                CaptainTileName(name: tile.captain.name, width: side, isEmphasized: tile.isUnread || isSelected)
            }
            .contentShape(.rect)
        }
        .buttonStyle(CaptainTileButtonStyle())
        .captainMenu(
            tile,
            placement: .tile,
            context: menu,
            cornerRadius: CaptainMarkGeometry(side: side).cornerRadius + CaptainTilesGrid.plateInset
        )
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }
}

/// The avatar with its plate, drawn while the tile is pressed or selected.
private struct CaptainTilePlate: View {
    let tile: CaptainTilePresentation
    let side: CGFloat
    let isSelected: Bool

    @Environment(\.isCaptainTilePressed) private var isPressed
    @Environment(\.colorScheme) private var colorScheme

    var body: some View {
        CaptainFaceMark(captain: tile.captain, side: side, isWorking: tile.isWorking, isUnread: tile.isUnread)
            .padding(CaptainTilesGrid.plateInset)
            .background {
                RoundedRectangle(cornerRadius: plateRadius, style: .continuous)
                    .fill(HausPlatformColor.label.opacity(isPressed || isSelected ? plateOpacity : 0))
            }
            .animation(.easeOut(duration: 0.1), value: isPressed)
    }

    private var plateRadius: CGFloat {
        CaptainMarkGeometry(side: side).cornerRadius + CaptainTilesGrid.plateInset
    }

    private var plateOpacity: Double {
        colorScheme == .dark ? HausDensity.selectionFillDark : HausDensity.selectionFillLight
    }
}

/// The name, never wider than the avatar: a short one sits centred, a long
/// one runs from the leading edge and fades out over the avatar's last
/// quarter, so short names are never dimmed.
private struct CaptainTileName: View {
    let name: String
    let width: CGFloat
    let isEmphasized: Bool

    @Environment(\.isDenseList) private var isDense

    var body: some View {
        ViewThatFits(in: .horizontal) {
            label
            label
                .frame(width: width, alignment: .leading)
                .mask {
                    LinearGradient(
                        stops: [.init(color: .black, location: 0.75), .init(color: .clear, location: 1)],
                        startPoint: .leading,
                        endPoint: .trailing
                    )
                }
        }
        .frame(width: width)
        .accessibilityHidden(true)
    }

    private var label: some View {
        Text(name)
            .hausFont(role)
            .foregroundStyle(HausPlatformColor.ink)
            .lineLimit(1)
            .fixedSize()
    }

    private var role: HausTextRole {
        switch (isDense, isEmphasized) {
        case (true, true): .denseChromeEmphasized
        case (true, false): .denseChrome
        case (false, true): .chromeEmphasized
        case (false, false): .chrome
        }
    }
}

private struct CaptainTileButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.environment(\.isCaptainTilePressed, configuration.isPressed)
    }
}

extension EnvironmentValues {
    @Entry var isCaptainTilePressed = false
}
