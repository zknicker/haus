import Foundation
import HausAppModel
import HausModels
import HausUI

/// Home's and Projects' rows, from the Chat list, the Captains and their live
/// work, the active Tasks, and the Projects.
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
        let projects = Dictionary(projectRows.map { ($0.chatID, $0) }, uniquingKeysWith: { first, _ in first })
        let people = Dictionary(personRows.map { ($0.chatID, $0) }, uniquingKeysWith: { first, _ in first })
        return HomeSidebarPresentation(
            projects: HomeSidebar.projectChatIDs(chats).compactMap { projects[$0] },
            tasks: HomeSidebar.openTasks(tasks.activeTasks ?? []).map(homeTaskRow),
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

    /// The desktop sidebar's order everywhere a Project is listed: `#all`
    /// first, then the Server's order (`HomeSidebar.projectChatIDs`).
    var projectRows: [ProjectRowPresentation] {
        let counts = tasks.activeTasks.map(ProjectTaskCounts.active)
        let unreadIDs = Set((unreadChats ?? []).map(\.id))
        let channels = Dictionary(chats.filter { $0.kind == .channel }.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        return HomeSidebar.projectChatIDs(chats)
            .compactMap { channels[$0] }
            .map { chat in
                ProjectRowPresentation(
                    chatID: chat.id,
                    name: chat.name ?? (chat.isAll ? "all" : "Project"),
                    appearance: ChannelAppearance(icon: chat.icon, color: chat.color),
                    isAll: chat.isAll,
                    captains: chat.participantAgentIDs.compactMap { agentsByID[$0] }.map(captainIdentity),
                    openTaskCount: counts.map { $0[chat.id] ?? 0 },
                    lastActivityAt: chat.lastMessage?.createdAt ?? chat.lastActivityAt,
                    isUnread: unreadIDs.contains(chat.id),
                    projectID: projects.project(chatID: chat.id)?.id
                )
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
