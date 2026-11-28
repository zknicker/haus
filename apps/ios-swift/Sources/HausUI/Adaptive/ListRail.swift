import SwiftUI

/// A list column at rail width (specs/ios-app.md, iPhone Duo): compose at
/// the top, the tab's marks in groups split by a hairline, and the Haus ghost
/// at the bottom, which brings back the full list (`\.revealListColumn`).
/// Every mark sits in the same 44 pt slot at the same spacing, so nothing
/// overlaps however many there are; a long list scrolls.
public struct ListRail<Target: Hashable & Sendable>: View {
    private let groups: [[ListRailItem<Target>]]
    private let onCompose: (() -> Void)?
    private let onSelect: (Target) -> Void

    @Environment(\.revealListColumn) private var reveal

    public init(
        groups: [[ListRailItem<Target>]],
        onCompose: (() -> Void)?,
        onSelect: @escaping (Target) -> Void
    ) {
        self.groups = groups.filter { !$0.isEmpty }
        self.onCompose = onCompose
        self.onSelect = onSelect
    }

    public var body: some View {
        FoldReader { size, fold in
            VStack(spacing: RailSize.spacing) {
                if let onCompose {
                    ListRailButton(title: "Ask anything", action: onCompose) {
                        Image(systemName: "square.and.pencil")
                            .font(.system(size: 19))
                            .foregroundStyle(HausPlatformColor.accentInk)
                    }
                }
                ScrollView {
                    VStack(spacing: RailSize.spacing) {
                        ForEach(Array(groups.enumerated()), id: \.offset) { index, group in
                            if index > 0 {
                                Capsule()
                                    .fill(HausPlatformColor.hairline)
                                    .frame(width: RailSize.mark, height: 1)
                            }
                            ForEach(group) { item in
                                ListRailMark(item: item) { onSelect(item.target) }
                            }
                        }
                    }
                    .padding(.vertical, 4)
                    .frame(maxWidth: .infinity)
                }
                .scrollIndicators(.hidden)
                .padding(.bottom, ListRailFold.gap(height: size.height, fold: fold))
                ListRailButton(title: "Show list", action: { reveal?() }) {
                    HausGhost(fill: .iridescent, size: 24)
                }
            }
            .padding(.top, ListRailFold.topPadding)
            .padding(.bottom, ListRailFold.bottomPadding)
        }
        .frame(width: ListColumnLayout.railWidth)
        .frame(maxHeight: .infinity)
        .background(HausPlatformColor.canvas.ignoresSafeArea())
    }
}

/// Half open on a surface the fold runs across the rail: its marks scroll
/// above the fold and the ghost waits below it, each 28 pt clear.
enum ListRailFold {
    static let topPadding: CGFloat = 12
    static let bottomPadding: CGFloat = 16

    /// The room under the marks' scroll view that leaves the fold, and the
    /// clearance either side of it, empty.
    static func gap(height: CGFloat, fold: Fold?) -> CGFloat {
        guard let fold, fold.isActive, fold.direction == .horizontal, fold.divides(height) else { return 0 }
        let marksEnd = height - bottomPadding - RailSize.slot - RailSize.spacing
        return max(marksEnd - (fold.span.lowerBound - Fold.clearance), 0)
    }
}

enum RailSize {
    static let spacing: CGFloat = 12
    static let slot: CGFloat = 44
    static let mark: CGFloat = 32
}

private struct ListRailButton<Glyph: View>: View {
    let title: String
    let action: () -> Void
    @ViewBuilder let glyph: Glyph

    var body: some View {
        Button(action: action) {
            glyph
                .frame(width: RailSize.slot, height: RailSize.slot)
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .help(title)
        .accessibilityLabel(title)
    }
}
