import Foundation
import HausModels
import Testing
@testable import HausAppModel

/// Home's list column follows the desktop sidebar's membership and order
/// (`apps/website/src/features/capy-shell/sidebar-layout.ts`).
struct HomeSidebarTests {
    @Test func channelsAreTheOnesTheReaderJoinedInTheChatListsOrder() {
        let chats = [
            chat("chat_ops", kind: "channel", members: ["user_me"]),
            chat("chat_dm", kind: "dm", peerUserID: "user_ada", members: ["user_me"]),
            chat("chat_random", kind: "channel", members: ["user_ada"]),
            chat("chat_product", kind: "channel", members: ["user_ada", "user_me"]),
            chat("chat_captain", kind: "captain", peerAgentID: "agent_blippy", members: ["user_me"]),
        ]

        #expect(HomeSidebar.channels(chats, viewerUserID: "user_me").map(\.id) == ["chat_ops", "chat_product"])
        #expect(HomeSidebar.channels(chats, viewerUserID: nil).isEmpty)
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

    @Test func everyCaptainIsALooseRowUntilFoldersLoad() {
        let groups = HomeSidebar.captainGroups(agentIDs: ["a1", "a2"], folders: nil)

        #expect(groups == HomeSidebar.CaptainGroups(loose: ["a1", "a2"], folders: []))
    }

    @Test func captainsAreLooseRowsOrRowsUnderTheirFolderInTheCaptainsOrder() {
        let folders = CaptainFolders(folders: [
            CaptainFolder(agentIDs: ["a4", "a1"], id: "f_ops", name: "Ops"),
            CaptainFolder(agentIDs: [], id: "f_empty", name: "Empty"),
        ])

        let groups = HomeSidebar.captainGroups(agentIDs: ["a1", "a2", "a3", "a4"], folders: folders)

        #expect(groups.loose == ["a2", "a3"])
        #expect(groups.folders.map(\.id) == ["f_ops", "f_empty"])
        #expect(groups.folders.map(\.agentIDs) == [["a1", "a4"], []])
    }

    private func chat(
        _ id: String,
        kind: String,
        peerUserID: String? = nil,
        peerAgentID: String? = nil,
        members: [String] = []
    ) -> ChatSummary {
        let user = peerUserID.map { #""\#($0)""# } ?? "null"
        let agent = peerAgentID.map { #""\#($0)""# } ?? "null"
        let users = members.map { #""\#($0)""# }.joined(separator: ",")
        let json = """
            {"archivedAt":null,"archivedByAgentId":null,"archivedByUserId":null,"captainChat":null,
             "createdAt":"2026-01-01T00:00:00Z","id":"\(id)",
             "kind":"\(kind)","lastActivityAt":null,"lastMessage":null,"lastMessageSequence":1,
             "name":"\(id)","participantAgentIds":[],"participantUserIds":[\(users)],"peerAgentDisplayName":null,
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
