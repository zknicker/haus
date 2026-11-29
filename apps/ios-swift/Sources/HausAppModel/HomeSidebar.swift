import Foundation
import HausModels

/// What Home's list column lists at regular width, by the desktop sidebar's
/// rules (`apps/website/src/features/capy-shell/sidebar-layout.ts`): the
/// Projects with the team room `#all` first, then the active Tasks with the
/// ones waiting on the reader first, then the people the reader has a DM with.
public enum HomeSidebar {
    /// `#all`, then every other Channel in the Chat list's order.
    public static func projectChatIDs(_ chats: [ChatSummary]) -> [String] {
        let channels = chats.filter { $0.kind == .channel }
        return channels.filter(\.isAll).map(\.id) + channels.filter { !$0.isAll }.map(\.id)
    }

    /// Active Tasks: the ones that need the reader first, then the newest.
    public static func openTasks(_ tasks: [TaskRecord]) -> [TaskRecord] {
        tasks
            .filter { !$0.isArchived }
            .sorted { left, right in
                if left.needsYou != right.needsYou { return left.needsYou }
                if left.createdAt != right.createdAt { return left.createdAt > right.createdAt }
                return left.shortID < right.shortID
            }
    }

    /// DMs with a person, not with a Captain.
    public static func personChatIDs(_ chats: [ChatSummary]) -> [String] {
        chats.filter { $0.kind == .dm && $0.peerAgentID == nil && $0.peerUserID != nil }.map(\.id)
    }
}
