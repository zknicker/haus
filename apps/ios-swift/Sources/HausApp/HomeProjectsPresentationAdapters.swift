import Foundation
import HausAppModel
import HausModels
import HausUI

/// Home's rows, from the Chat list, the Captains and their live work, and the
/// active Tasks.
extension HausStore {
    func captainIdentity(_ agent: AgentSummary) -> CaptainIdentity {
        CaptainIdentity(id: agent.id, name: agent.displayName, avatarURL: resolvedAvatarURL(agent.avatarURL))
    }

    var captainTiles: [CaptainTilePresentation] {
        let unreadAgentIDs = Set((unreadChats ?? []).compactMap(\.captainID))
        return agents.map { agent in
            let presence = presence(availability(for: agent))
            return CaptainTilePresentation(
                captain: captainIdentity(agent),
                isWorking: presence == .working || currentActivityByAgentID[agent.id] != nil,
                isUnread: unreadAgentIDs.contains(agent.id),
                isResting: CaptainTilePresentation.isResting(presence)
            )
        }
    }

    /// Home's sections after the Captains, by the desktop sidebar's rules
    /// (`HomeSidebar`). Nil until the Chat list has landed.
    var homeSidebar: HomeSidebarPresentation? {
        guard hasLoadedChats else { return nil }
        let people = Dictionary(personRows.map { ($0.chatID, $0) }, uniquingKeysWith: { first, _ in first })
        return HomeSidebarPresentation(
            tasks: HomeSidebar.openTasks(tasks.activeTasks ?? []).map(homeTaskRow),
            channels: homeChannelRows,
            people: HomeSidebar.personChatIDs(chats).compactMap { people[$0] }
        )
    }

    private func homeTaskRow(_ task: TaskRecord) -> HomeRowPresentation {
        let captain = task.captainID.flatMap { agentsByID[$0] }.map(captainIdentity)
        let starter = captain?.name ?? task.createdBy.userID.map(personName)
        let disc = TaskDiscState(task)
        return HomeRowPresentation(
            id: task.id,
            lead: .task(disc),
            title: task.title,
            subtitle: [starter, disc.label].compactMap(\.self).joined(separator: " · "),
            metaCaptain: captain,
            time: task.createdAt,
            timePlacement: .meta,
            isUnread: task.chatID.map(isUnreadTaskChat) ?? false,
            target: .task(task.id),
            markReadChatID: task.chatID
        )
    }

    private var homeChannelRows: [HomeRowPresentation] {
        let unreadIDs = Set((unreadChats ?? []).map(\.id))
        return HomeSidebar.channels(chats, viewerUserID: members?.viewerUserID).compactMap { chat in
            chat.name.map { name in
                .channel(
                    chatID: chat.id,
                    name: name,
                    lastActivityAt: chat.lastMessage?.createdAt ?? chat.lastActivityAt ?? chat.createdAt,
                    isUnread: unreadIDs.contains(chat.id)
                )
            }
        }
    }

    var personRows: [PersonRowPresentation] {
        let unreadIDs = Set((unreadChats ?? []).map(\.id))
        return chats.compactMap { chat in
            guard chat.kind == .dm, let userID = chat.peerUserID else { return nil }
            return PersonRowPresentation(
                chatID: chat.id,
                name: personName(userID),
                avatarURL: resolvedAvatarURL(membersByID[userID]?.avatarURL),
                isUnread: unreadIDs.contains(chat.id)
            )
        }
    }

    func personName(_ userID: String) -> String {
        let member = membersByID[userID]
        return member?.displayName ?? member?.handle ?? member?.email ?? "Former member"
    }
}
