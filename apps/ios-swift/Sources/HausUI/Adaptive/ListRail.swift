import SwiftUI

/// A list column at rail width (specs/ios-app.md, iPhone Duo): 52 pt docked
/// to the leading edge, compose in the 48 pt header band, the tab's marks in
/// groups split by a 20 pt hairline, and the Haus ghost at the bottom, which
/// brings back the full list (`\.revealListColumn`). The marks sit 42 pt
/// apart and scroll when they run long, fading out at both ends, so a rail
/// shortened by the keyboard keeps its ghost above it and never ends on a
/// sliced mark.
public struct ListRail: View {
    private let groups: [[ListRailItem]]
    private let onCompose: (() -> Void)?
    private let onSelect: (ListRailTarget) -> Void

    /// The order the rail first drew its marks in, kept while it shows.
    @State private var placed: [ListRailTarget] = []
    @Environment(\.revealListColumn) private var reveal
    @ScaledMetric(relativeTo: .body) private var glyph = HausDensity.railGlyph
    @ScaledMetric(relativeTo: .body) private var tile = HausDensity.railSelection

    public init(
        groups: [[ListRailItem]],
        onCompose: (() -> Void)?,
        onSelect: @escaping (ListRailTarget) -> Void
    ) {
        self.groups = groups.filter { !$0.isEmpty }
        self.onCompose = onCompose
        self.onSelect = onSelect
    }

    public var body: some View {
        FoldReader { size, fold in
            VStack(spacing: 0) {
                compose
                    .frame(height: HausDensity.headerBand)
                    .padding(.top, HausDensity.railBandTop)
                ScrollView {
                    VStack(spacing: RailSize.pitchGap) {
                        ForEach(Array(shownGroups.enumerated()), id: \.offset) { index, group in
                            if index > 0 { RailDivider() }
                            ForEach(group) { item in
                                ListRailMark(item: item) { onSelect(item.target) }
                            }
                        }
                    }
                    .padding(.vertical, RailSize.pitchGap)
                    .frame(maxWidth: .infinity)
                }
                .scrollIndicators(.hidden)
                .mask { RailScrollFade() }
                .padding(.bottom, ListRailFold.gap(height: size.height, fold: fold))
                ListRailButton(title: "Show list", side: tile, action: { reveal?() }) {
                    HausGhost(fill: .iridescent, size: glyph + 5)
                }
            }
            .padding(.bottom, ListRailFold.bottomPadding)
        }
        .frame(width: ListColumnLayout.railWidth)
        .frame(maxHeight: .infinity)
        .background(HausPlatformColor.canvas.ignoresSafeArea())
        .onChange(of: groups.joined().map(\.target), initial: true) { _, targets in
            placed = RailOrder.kept(targets, placed: placed)
        }
    }

    /// Sending or new activity reorders the lists behind a rail; the rail
    /// keeps each mark where it first drew it, so nothing moves under the
    /// finger, and takes the new order the next time it shows.
    private var shownGroups: [[ListRailItem]] {
        groups.map { group in
            let byTarget = Dictionary(group.map { ($0.target, $0) }, uniquingKeysWith: { first, _ in first })
            return RailOrder.kept(group.map(\.target), placed: placed).compactMap { byTarget[$0] }
        }
    }

    @ViewBuilder
    private var compose: some View {
        if let onCompose {
            ListRailButton(title: "New Task", side: tile, action: onCompose) {
                Image(systemName: "square.and.pencil")
                    .font(.system(size: glyph, weight: .medium))
                    .foregroundStyle(HausPlatformColor.ink)
            }
        } else {
            Color.clear
        }
    }
}

/// Half open on a surface the fold runs across the rail: its marks scroll
/// above the fold and the ghost waits below it, each 28 pt clear.
enum ListRailFold {
    static let bottomPadding: CGFloat = 12

    /// The room under the marks' scroll view that leaves the fold, and the
    /// clearance either side of it, empty.
    static func gap(height: CGFloat, fold: Fold?) -> CGFloat {
        guard let fold, fold.isActive, fold.direction == .horizontal, fold.divides(height) else { return 0 }
        let marksEnd = height - bottomPadding - HausDensity.hitTarget
        return max(marksEnd - (fold.span.lowerBound - Fold.clearance), 0)
    }
}

/// A rail's marks in the order it first drew them: marks it has not drawn
/// yet follow in the list's order, and marks that left the list drop out.
enum RailOrder {
    static func kept<ID: Hashable>(_ current: [ID], placed: [ID]) -> [ID] {
        let present = Set(current)
        let kept = placed.filter(present.contains)
        let keptSet = Set(kept)
        return kept + current.filter { !keptSet.contains($0) }
    }
}

enum RailSize {
    /// The gap between 36 pt tiles that sets the 42 pt pitch.
    static let pitchGap = HausDensity.railPitch - HausDensity.railSelection
}

/// The 20 pt hairline between a rail's groups, 8 pt clear above and below
/// beyond the marks' own gap.
private struct RailDivider: View {
    @Environment(\.displayScale) private var displayScale

    var body: some View {
        Rectangle()
            .fill(HausPlatformColor.separator)
            .frame(width: HausDensity.railDivider, height: 1 / displayScale)
            .padding(.vertical, HausDensity.railGroupGap - RailSize.pitchGap)
            .accessibilityHidden(true)
    }
}

/// The marks fade out over their last 12 pt above the ghost and under the
/// compose button, so a long rail never ends on a sliced mark.
private struct RailScrollFade: View {
    var body: some View {
        VStack(spacing: 0) {
            LinearGradient(colors: [.clear, .black], startPoint: .top, endPoint: .bottom).frame(height: 12)
            Color.black
            LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .bottom).frame(height: 12)
        }
    }
}

private struct ListRailButton<Glyph: View>: View {
    let title: String
    let side: CGFloat
    let action: () -> Void
    @ViewBuilder let glyph: Glyph

    var body: some View {
        Button(action: action) {
            glyph
                .frame(width: side, height: side)
                .frame(width: HausDensity.hitTarget, height: HausDensity.hitTarget)
                .contentShape(.rect)
        }
        .buttonStyle(.pressable)
        .help(title)
        .accessibilityLabel(title)
    }
}
