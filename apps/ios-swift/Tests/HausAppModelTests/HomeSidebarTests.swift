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

    @Test func tasksDropArchivedOnesAndListTheNewestFirst() {
        let older = task("older", minutesAgo: 30)
        let newer = task("newer", minutesAgo: 5)
        let oldest = task("oldest", minutesAgo: 60)
        let archived = task("archived", minutesAgo: 1, archived: true)

        #expect(HomeSidebar.openTasks([older, archived, newer, oldest]).map(\.id) == ["newer", "older", "oldest"])
    }

    @Test func everyCaptainIsATileUntilPinsLoad() {
        let groups = HomeSidebar.captainGroups(agentIDs: ["a1", "a2"], pins: nil, folders: nil)

        #expect(groups == HomeSidebar.CaptainGroups(pinned: ["a1", "a2"], loose: [], folders: []))
    }

    @Test func unpinnedCaptainsAreLooseRowsOrRowsUnderTheirFolder() {
        let folders = CaptainFolders(folders: [
            CaptainFolder(agentIDs: ["a4", "a1"], id: "f_ops", name: "Ops"),
            CaptainFolder(agentIDs: [], id: "f_empty", name: "Empty"),
        ])

        let groups = HomeSidebar.captainGroups(
            agentIDs: ["a1", "a2", "a3", "a4"],
            pins: AgentPins(unpinnedAgentIDs: ["a4", "a3", "a2"]),
            folders: folders
        )

        #expect(groups.pinned == ["a1"])
        #expect(groups.loose == ["a2", "a3"])
        #expect(groups.folders.map(\.id) == ["f_ops", "f_empty"])
        #expect(groups.folders.map(\.agentIDs) == [["a4"], []])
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

    private func task(_ id: String, minutesAgo: Int, archived: Bool = false) -> TaskRecord {
        let created = Date(timeIntervalSince1970: 1_800_000_000 - Double(minutesAgo * 60))
        return TaskRecord(
            id: id,
            shortID: "k3mq7xt\(id.count)",
            title: id,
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
