import SwiftUI

extension View {
    /// Home's header. Leading the list column under stock bars it is the Haus
    /// ghost, as the desktop sidebar leads with it, and no title; elsewhere it
    /// is Home's screen title.
    @ViewBuilder
    func homeHeader(leadsColumn: Bool, tempo: HausGhostTempo) -> some View {
        #if os(iOS)
        if leadsColumn {
            navigationTitle("")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .topBarLeading) {
                        HomeGhostMark(tempo: tempo)
                    }
                    .sharedBackgroundVisibility(.hidden)
                }
        } else {
            hausScreenTitle("Home")
        }
        #else
        hausScreenTitle("Home")
        #endif
    }
}

/// The ghost that leads Home's 48 pt header band in the list column.
private struct HomeGhostMark: View {
    let tempo: HausGhostTempo
    @ScaledMetric(relativeTo: .title3) private var side = HausDensity.homeGhost

    var body: some View {
        HausGhost(fill: .iridescent, animated: true, tempo: tempo, size: side)
            .frame(minWidth: HausDensity.hitTarget, alignment: .leading)
            .accessibilityElement()
            .accessibilityLabel("Home")
            .accessibilityAddTraits(.isHeader)
    }
}

/// A list column header's one button: a plain 17 pt glyph in a 32 pt box,
/// with the full 44 pt to tap, and none of the bar's glass behind it, as the
/// rail's compose draws.
public struct ColumnHeaderButton: ToolbarContent {
    private let title: String
    private let systemImage: String
    private let action: () -> Void

    public init(_ title: String, systemImage: String, action: @escaping () -> Void) {
        self.title = title
        self.systemImage = systemImage
        self.action = action
    }

    public var body: some ToolbarContent {
        ToolbarItem(placement: .primaryAction) {
            ColumnHeaderGlyph(title: title, systemImage: systemImage, action: action)
        }
        .sharedBackgroundVisibility(.hidden)
    }
}

private struct ColumnHeaderGlyph: View {
    let title: String
    let systemImage: String
    let action: () -> Void

    @ScaledMetric(relativeTo: .body) private var glyph = HausDensity.headerGlyph
    @ScaledMetric(relativeTo: .body) private var side = HausDensity.headerButton

    var body: some View {
        Button(action: action) {
            Image(systemName: systemImage)
                .font(.system(size: glyph, weight: .medium))
                .foregroundStyle(HausPlatformColor.ink)
                .frame(width: side, height: side)
                .frame(minWidth: HausDensity.hitTarget, minHeight: HausDensity.hitTarget)
                .contentShape(.rect)
        }
        .buttonStyle(.pressable)
        .help(title)
        .accessibilityLabel(title)
    }
}

/// A section label in Home's list column with its create button at its end,
/// as the desktop sidebar's sections carry New Captain and New project.
struct SidebarSectionLabel: View {
    let title: String
    let actionTitle: String
    let action: (() -> Void)?

    @ScaledMetric(relativeTo: .caption) private var glyph: CGFloat = 14

    var body: some View {
        HStack(spacing: 8) {
            SectionCountLabel(title)
            Spacer(minLength: 0)
            if let action {
                Button(actionTitle, systemImage: "plus", action: action)
                    .labelStyle(.iconOnly)
                    .font(.system(size: glyph, weight: .medium))
                    .foregroundStyle(HausPlatformColor.mutedInk)
                    .frame(width: HausDensity.headerButton, height: HausDensity.headerButton)
                    .contentShape(.rect.inset(by: -6))
                    .buttonStyle(.borderless)
            }
        }
    }
}
