import SwiftUI

/// One rail mark in a 36 pt tile, 42 pt apart: a Captain or person as their
/// 28 pt avatar in full color, a Project or setting as a 17 pt monochrome
/// glyph that turns to ink when selected. The selected tile takes the list's
/// selection fill. A Tasks activity dot takes the corner a Captain's working
/// badge would. Long press names it, and pointer hover shows the name.
struct ListRailMark: View {
    let item: ListRailItem
    let action: () -> Void

    @ScaledMetric(relativeTo: .body) private var tile = HausDensity.railSelection
    @ScaledMetric(relativeTo: .body) private var avatar = HausDensity.railAvatar
    @ScaledMetric(relativeTo: .body) private var glyph = HausDensity.railGlyph

    var body: some View {
        Button(action: action) {
            mark
                .overlay(alignment: .topTrailing) {
                    if item.isUnread { RailDot(color: HausPlatformColor.accent).offset(x: 3, y: -3) }
                }
                .overlay(alignment: .bottomTrailing) {
                    if let activity = item.activity {
                        RailDot(color: activity == .working ? HausPlatformColor.accent : HausPlatformColor.faintInk)
                            .offset(x: 3, y: 3)
                    }
                }
                .frame(width: tile, height: tile)
                .listSelection(item.isSelected)
                .frame(width: HausDensity.hitTarget, height: tile)
                .contentShape(.rect.inset(by: min(tile - HausDensity.hitTarget, 0) / 2))
        }
        .buttonStyle(.plain)
        .contextMenu {
            Section(item.label) {
                Button("Open", systemImage: "arrow.up.right", action: action)
            }
        }
        .help(item.label)
        .accessibilityLabel(item.label)
        .accessibilityValue(accessibilityValue)
    }

    @ViewBuilder
    private var mark: some View {
        switch item.mark {
        case let .captain(captain, isWorking):
            CaptainFaceMark(captain: captain, side: avatar, isWorking: isWorking && item.activity == nil)
        case let .person(name, avatarURL):
            AvatarView(name: name, url: avatarURL, size: avatar)
        case .project(let appearance):
            ChannelMonochromeGlyph(appearance: appearance, size: glyph)
                .foregroundStyle(ink)
        case .icon(let name):
            HausIcon(name, size: glyph, weight: 1.6)
                .foregroundStyle(ink)
        }
    }

    private var ink: Color {
        item.isSelected ? HausPlatformColor.ink : HausPlatformColor.mutedInk
    }

    private var accessibilityValue: String {
        [
            item.isUnread ? "Unread" : nil,
            item.activity == .working ? "Working Tasks" : item.activity == .open ? "Open Tasks" : nil,
        ]
        .compactMap(\.self)
        .joined(separator: ", ")
    }
}

/// A 7 pt dot on a rail mark's corner, ringed in the rail's canvas.
private struct RailDot: View {
    let color: Color
    @ScaledMetric(relativeTo: .body) private var side = HausDensity.railActivityDot

    var body: some View {
        Circle()
            .fill(color)
            .frame(width: side, height: side)
            .padding(1.5)
            .background(HausPlatformColor.canvas, in: Circle())
            .accessibilityHidden(true)
    }
}
