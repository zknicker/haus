import Foundation
import HausModels

/// What Home lists, by the desktop sidebar's rules
/// (`apps/website/src/features/capy-shell/sidebar-layout.ts`): the Projects
/// with the team room `#all` first, then the Captains as loose rows and
/// folders, then the active Tasks newest first, then the people the reader
/// has a DM with.
public enum HomeSidebar {
    /// The Captains as the sidebar groups them (`captain-groups.ts`): the
    /// ones in no folder are loose rows, the rest rows under the folder they
    /// are filed in. Every list keeps `agentIDs`' order, and folders keep the
    /// Server's.
    public struct CaptainGroups: Equatable, Sendable {
        public struct Folder: Identifiable, Equatable, Sendable {
            public let id: String
            public let name: String
            public let agentIDs: [String]
        }

        public let loose: [String]
        public let folders: [Folder]
    }

    public static func captainGroups(agentIDs: [String], folders: CaptainFolders?) -> CaptainGroups {
        let filed = (folders?.folders ?? []).reduce(into: [String: String]()) { result, folder in
            for agentID in folder.agentIDs where result[agentID] == nil {
                result[agentID] = folder.id
            }
        }
        return CaptainGroups(
            loose: agentIDs.filter { filed[$0] == nil },
            folders: (folders?.folders ?? []).map { folder in
                CaptainGroups.Folder(
                    id: folder.id,
                    name: folder.name,
                    agentIDs: agentIDs.filter { filed[$0] == folder.id }
                )
            }
        )
    }

    /// `#all`, then every other Channel in the Chat list's order.
    public static func projectChatIDs(_ chats: [ChatSummary]) -> [String] {
        let channels = chats.filter { $0.kind == .channel }
        return channels.filter(\.isAll).map(\.id) + channels.filter { !$0.isAll }.map(\.id)
    }

    /// Active Tasks, newest first.
    public static func openTasks(_ tasks: [TaskRecord]) -> [TaskRecord] {
        tasks
            .filter { !$0.isArchived }
            .sorted { left, right in
                if left.createdAt != right.createdAt { return left.createdAt > right.createdAt }
                return left.shortID < right.shortID
            }
    }

    /// DMs with a person, not with a Captain.
    public static func personChatIDs(_ chats: [ChatSummary]) -> [String] {
        chats.filter { $0.kind == .dm && $0.peerAgentID == nil && $0.peerUserID != nil }.map(\.id)
    }
}
