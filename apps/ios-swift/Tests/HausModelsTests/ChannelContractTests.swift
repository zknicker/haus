import Foundation
import XCTest
@testable import HausModels

final class ChannelContractTests: XCTestCase {
    func testEveryChannelProcedureNamesItsServerPath() {
        XCTAssertEqual(ChannelProcedures.create.path, "chat.createChannel")
        XCTAssertEqual(ChannelProcedures.rename.path, "chat.renameChannel")
        XCTAssertEqual(ChannelProcedures.addMembers.path, "chat.addChannelMembers")
        XCTAssertEqual(ChannelProcedures.removeMember.path, "chat.removeChannelMember")
        XCTAssertEqual(ChannelProcedures.archive.path, "chat.archiveChannel")
        XCTAssertEqual(ChannelProcedures.restore.path, "chat.unarchiveChannel")
        XCTAssertEqual(ChannelProcedures.create.kind, .mutation)
    }

    func testAHandleNameIsOneWordOfUpToThirtyTwoCharacters() {
        XCTAssertTrue(HandleName.isValid("launch-plans"))
        XCTAssertTrue(HandleName.isValid("2026_Q1"))
        XCTAssertTrue(HandleName.isValid(String(repeating: "a", count: 32)))
        XCTAssertFalse(HandleName.isValid(String(repeating: "a", count: 33)))
        XCTAssertFalse(HandleName.isValid(""))
        XCTAssertFalse(HandleName.isValid("-plans"))
        XCTAssertFalse(HandleName.isValid("launch plans"))
        XCTAssertFalse(HandleName.isValid("launch!"))
        XCTAssertFalse(HandleName.isValid("café"))
    }

    func testATypedSpaceBecomesADash() {
        XCTAssertEqual(HandleName.typed("launch plans"), "launch-plans")
        XCTAssertEqual(HandleName.typed("launch "), "launch-")
        XCTAssertEqual(HandleName.typed("  launch   plans"), "launch-plans")
    }

    func testCreateAndRenameSendTheirExactShapeAndRefuseABadName() throws {
        let create = try XCTUnwrap(ChannelCreateInput(
            name: "planning", serverID: "server_1", members: ChannelMemberIDs([.agent("agent_1"), .user("user_2")])
        ))
        XCTAssertEqual(try ContractFixtures.encoded(create), try ContractFixtures.object(
            #"{"agentIds":["agent_1"],"name":"planning","serverId":"server_1","userIds":["user_2"]}"#
        ))
        XCTAssertNil(ChannelCreateInput(name: "has space", serverID: "server_1", members: ChannelMemberIDs()))

        let rename = try XCTUnwrap(ChannelRenameInput(chatID: "chat_1", name: "plans", serverID: "server_1"))
        XCTAssertEqual(try ContractFixtures.encoded(rename), try ContractFixtures.object(
            #"{"chatId":"chat_1","name":"plans","serverId":"server_1"}"#
        ))
        XCTAssertNil(ChannelRenameInput(chatID: "chat_1", name: "", serverID: "server_1"))
    }

    func testAddingNamesEveryoneAndRemovingNamesOneMember() throws {
        let add = ChannelAddMembersInput(
            chatID: "chat_1", serverID: "server_1", members: ChannelMemberIDs(userIDs: ["user_1"])
        )
        XCTAssertEqual(try ContractFixtures.encoded(add), try ContractFixtures.object(
            #"{"agentIds":[],"chatId":"chat_1","serverId":"server_1","userIds":["user_1"]}"#
        ))
        let captain = ChannelRemoveMemberInput(chatID: "chat_1", member: .agent("agent_1"), serverID: "server_1")
        XCTAssertEqual(try ContractFixtures.encoded(captain), try ContractFixtures.object(
            #"{"agentId":"agent_1","chatId":"chat_1","serverId":"server_1"}"#
        ))
        let person = ChannelRemoveMemberInput(chatID: "chat_1", member: .user("user_1"), serverID: "server_1")
        XCTAssertEqual(try ContractFixtures.encoded(person), try ContractFixtures.object(
            #"{"chatId":"chat_1","serverId":"server_1","userId":"user_1"}"#
        ))
    }

    func testResultsDecode() throws {
        let created = try ContractFixtures.decode(
            ChannelCreateResult.self, #"{"chat":\#(ContractFixtures.chat),"created":false}"#
        )
        XCTAssertEqual(created.chat.id, "chat_sec")
        XCTAssertFalse(created.created)
        let changed = try ContractFixtures.decode(ChannelMutationResult.self, #"{"chat":\#(ContractFixtures.chat)}"#)
        XCTAssertEqual(changed.chat.name, "sec")
        let restored = try ContractFixtures.decode(
            ChannelLifecycleReceipt.self, #"{"archivedAt":null,"chatId":"chat_1","serverId":"server_1"}"#
        )
        XCTAssertNil(restored.archivedAt)
        XCTAssertEqual(restored.chatID, "chat_1")
    }

    func testAnyoneReadsAChannelAndOnlyAMemberPosts() throws {
        let channel = try ContractFixtures.decode(ChatSummary.self, ContractFixtures.chat)
        XCTAssertTrue(channel.canPost(userID: "user_1"))
        XCTAssertFalse(channel.canPost(userID: "user_2"))
        XCTAssertFalse(channel.canPost(userID: nil))

        let dm = try ContractFixtures.decode(
            ChatSummary.self, ContractFixtures.chat.replacingOccurrences(of: #""kind":"channel""#, with: #""kind":"dm""#)
        )
        XCTAssertTrue(dm.canPost(userID: "user_2"))
    }

    func testOnlySomeoneMentionedFromOutsideTheChannelIsAnOutsider() throws {
        let channel = try ContractFixtures.decode(ChatSummary.self, ContractFixtures.chat.replacingOccurrences(
            of: #""participantAgentIds":[]"#, with: #""participantAgentIds":["agent_in"]"#
        ))
        let mentioned = ChannelMemberIDs(agentIDs: ["agent_in", "agent_out"], userIDs: ["user_1", "user_out"])

        XCTAssertEqual(
            channel.outsiders(among: mentioned),
            ChannelMemberIDs(agentIDs: ["agent_out"], userIDs: ["user_out"])
        )
        XCTAssertTrue(channel.outsiders(among: ChannelMemberIDs(agentIDs: ["agent_in"])).isEmpty)
    }

    func testAPostToACaptainCarriesWhatWasSent() throws {
        let post = try ContractFixtures.decode(MessageChannelPost.self, """
        {"captain":{"agentId":"agt_tiny","content":"Is that a real failure?","createdAt":"2026-12-28T09:00:00.000Z"},
         "channelName":"Tiny","chatId":"chat_tiny","messageId":"m9"}
        """)
        XCTAssertEqual(post.captain?.agentID, "agt_tiny")
        XCTAssertEqual(post.captain?.content, "Is that a real failure?")
        XCTAssertEqual(post.captain?.createdAt, Date(timeIntervalSince1970: 1_798_448_400))
    }

    func testAMessageDecodesItsChannelPostsAndRequiresThem() throws {
        let message = """
        {"attachments":[],"author":{"kind":"human","userId":"user_1"},
         "channelPosts":[{"channelName":"planning","chatId":"chat_planning","messageId":"m9"}],
         "chatId":"chat_captain","claim":null,"content":"Tell #planning.","createdAt":"2026-12-22T09:00:00.000Z",
         "id":"m1","nonce":"n1","runId":null,"sequence":1,"serverId":"server_1"}
        """
        XCTAssertEqual(
            try ContractFixtures.decode(ChatMessage.self, message).channelPosts,
            [MessageChannelPost(channelName: "planning", chatID: "chat_planning", messageID: "m9")]
        )
        XCTAssertThrowsError(try ContractFixtures.decode(
            ChatMessage.self, message.replacingOccurrences(of: #""channelPosts""#, with: #""posts""#)
        ))
    }
}
