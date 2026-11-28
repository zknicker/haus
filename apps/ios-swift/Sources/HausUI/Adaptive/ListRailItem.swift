import Foundation

/// One mark in a list column's rail: what it opens, its name, the mark it
/// draws, its unread dot, and whether the detail shows it.
public struct ListRailItem<Target: Hashable & Sendable>: Identifiable, Hashable, Sendable {
    public enum Mark: Hashable, Sendable {
        /// A Captain's own avatar, with Home's working badge while it works.
        case captain(CaptainIdentity, isWorking: Bool)
        case person(name: String, avatarURL: URL?)
        /// A Project's icon in its color on its tile, as the list row draws it.
        case project(ChannelAppearance)
        /// A Task as its title's two letters, with its activity disc as a
        /// badge, since a rail of bare discs named no Task.
        case task(TaskDiscState, monogram: String)
        case icon(HausIconName)
    }

    public let target: Target
    public let label: String
    public let mark: Mark
    public let isUnread: Bool
    public let isSelected: Bool

    public var id: Target { target }

    public init(target: Target, label: String, mark: Mark, isUnread: Bool = false, isSelected: Bool) {
        self.target = target
        self.label = label
        self.mark = mark
        self.isUnread = isUnread
        self.isSelected = isSelected
    }
}
