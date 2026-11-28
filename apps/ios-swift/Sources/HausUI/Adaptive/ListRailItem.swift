import Foundation
import HausModels

/// What a rail mark opens: a Captain's DM, a Chat, or a row of You's list.
public enum ListRailTarget: Hashable, Sendable {
    case captain(String)
    case chat(String)
    case settings(SettingsRoute)
}

/// Open Tasks on the Tasks tab's rail, as a dot on the Captain or Project
/// that owns them: in the accent while one works or needs you.
public enum ListRailActivity: Hashable, Sendable {
    case open
    case working
}

/// One mark in a list column's rail: what it opens, its name, the mark it
/// draws, its unread dot or Task activity, and whether the detail shows it.
public struct ListRailItem: Identifiable, Hashable, Sendable {
    public enum Mark: Hashable, Sendable {
        /// A Captain's own avatar, with Home's working badge while it works.
        case captain(CaptainIdentity, isWorking: Bool)
        case person(name: String, avatarURL: URL?)
        /// A Project's glyph, monochrome, so the Captains' color stands apart.
        case project(ChannelAppearance)
        case icon(HausIconName)
    }

    public let target: ListRailTarget
    public let label: String
    public let mark: Mark
    public let isUnread: Bool
    public let activity: ListRailActivity?
    public let isSelected: Bool

    public var id: ListRailTarget { target }

    public init(
        target: ListRailTarget,
        label: String,
        mark: Mark,
        isUnread: Bool = false,
        activity: ListRailActivity? = nil,
        isSelected: Bool
    ) {
        self.target = target
        self.label = label
        self.mark = mark
        self.isUnread = isUnread
        self.activity = activity
        self.isSelected = isSelected
    }
}
