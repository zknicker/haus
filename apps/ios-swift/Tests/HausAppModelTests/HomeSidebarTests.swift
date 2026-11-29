import Foundation
import HausModels
import Testing
@testable import HausAppModel

/// Home's list column follows the desktop sidebar's membership and order
/// (`apps/website/src/features/capy-shell/sidebar-layout.ts`).
struct HomeSidebarTests {
    @Test func projectsLeadWithTheTeamRoomThenKeepTheChatListsOrder() {
        let chats = [
            chat("chat_ops", kind: "channel"),
            chat("chat_dm", kind: "dm", peerUserID: "user_ada"),
            chat("chat_all", kind: "channel", isAll: true),
            chat("chat_product", kind: "channel"),
            chat("chat_captain", kind: "captain", peerAgentID: "agent_blippy"),
        ]

        #expect(HomeSidebar.projectChatIDs(chats) == ["chat_all", "chat_ops", "chat_product"])
    }

    @Test func peopleAreDMsWithAPersonNeverACaptain() {
        let chats = [
            chat("chat_dm", kind: "dm", peerUserID: "user_ada"),
            chat("chat_agent_dm", kind: "dm", peerUserID: "user_ada", peerAgentID: "agent_blippy"),
            chat("chat_captain", kind: "captain", peerAgentID: "agent_blippy"),
        ]

        #expect(HomeSidebar.personChatIDs(chats) == ["chat_dm"])
    }

    @Test func tasksDropArchivedOnesAndPutTheOnesWaitingOnTheReaderFirstThenTheNewest() {
        let older = task("older", minutesAgo: 30)
        let newer = task("newer", minutesAgo: 5)
        let waiting = task("waiting", minutesAgo: 60, needsYou: true)
        let archived = task("archived", minutesAgo: 1, archived: true)

        #expect(HomeSidebar.openTasks([older, archived, newer, waiting]).map(\.id) == ["waiting", "newer", "older"])
    }

    private func chat(
        _ id: String,
        kind: String,
        isAll: Bool = false,
        peerUserID: String? = nil,
        peerAgentID: String? = nil
    ) -> ChatSummary {
        let user = peerUserID.map { #""\#($0)""# } ?? "null"
        let agent = peerAgentID.map { #""\#($0)""# } ?? "null"
        let json = """
            {"archivedAt":null,"archivedByUserId":null,"captainChat":null,"color":null,
             "createdAt":"2026-01-01T00:00:00Z","description":null,"icon":null,"id":"\(id)","isAll":\(isAll),
             "kind":"\(kind)","lastActivityAt":null,"lastMessage":null,"lastMessageSequence":1,
             "name":"\(id)","participantAgentIds":[],"participantUserIds":[],"peerAgentDisplayName":null,
             "peerAgentId":\(agent),"peerAgentRetired":false,"peerUserId":\(user),"serverId":"srv_a","unreadCount":0}
            """
        do {
            return try HausJSON.decoder().decode(ChatSummary.self, from: Data(json.utf8))
        } catch {
            preconditionFailure("Invalid fixture: \(error)")
        }
    }

    private func task(_ id: String, minutesAgo: Int, needsYou: Bool = false, archived: Bool = false) -> TaskRecord {
        let created = Date(timeIntervalSince1970: 1_800_000_000 - Double(minutesAgo * 60))
        return TaskRecord(
            id: id,
            shortID: "k3mq7xt\(id.count)",
            title: id,
            needsYou: needsYou,
            archivedAt: archived ? created : nil,
            projectID: "prj_a",
            serverID: "srv_a",
            version: 1,
            createdAt: created,
            updatedAt: created,
            createdBy: .user(userID: "user_me")
        )
    }
}
