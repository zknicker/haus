import SwiftUI

/// One rail mark at 32 pt in a 44 pt slot: a Captain or person as their
/// avatar, a Project as its icon on its tile, a Task as its disc, a setting
/// as its symbol. The selected slot takes the list's soft selection tile.
/// Long press names it, and pointer hover shows the name.
struct ListRailMark<Target: Hashable & Sendable>: View {
    let item: ListRailItem<Target>
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            mark
                .frame(width: RailSize.mark, height: RailSize.mark)
                .overlay(alignment: .topTrailing) {
                    if item.isUnread { unreadDot }
                }
                .frame(width: RailSize.slot, height: RailSize.slot)
                .listSelection(item.isSelected)
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .contextMenu {
            Section(item.label) {
                Button("Open", systemImage: "arrow.up.right", action: action)
            }
        }
        .help(item.label)
        .accessibilityLabel(item.label)
        .accessibilityValue(item.isUnread ? "Unread" : "")
    }

    @ViewBuilder
    private var mark: some View {
        switch item.mark {
        case let .captain(captain, isWorking):
            CaptainFaceMark(captain: captain, side: RailSize.mark, isWorking: isWorking)
        case let .person(name, avatarURL):
            AvatarView(name: name, url: avatarURL, size: RailSize.mark)
        case .project(let appearance):
            ChannelIconBox(appearance: appearance, size: RailSize.mark, glyphSize: 18)
        case .task(let state):
            TaskActivityDisc(state: state, size: 22)
        case .icon(let name):
            HausIcon(name, size: 22, weight: 1.6)
                .foregroundStyle(item.isSelected ? HausPlatformColor.ink : HausPlatformColor.mutedInk)
        }
    }

    private var unreadDot: some View {
        Circle()
            .fill(HausPlatformColor.accent)
            .frame(width: 8, height: 8)
            .padding(2)
            .background(HausPlatformColor.canvas, in: Circle())
            .offset(x: 4, y: -4)
            .accessibilityHidden(true)
    }
}
