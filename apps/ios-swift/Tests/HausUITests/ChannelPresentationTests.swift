import HausModels
@testable import HausUI
import Testing

struct ChannelPresentationTests {
    @Test func aMessageLinksOnceToEachChannelItLedTo() {
        let posts = [
            MessageChannelPost(channelName: "planning", chatID: "chat_planning", messageID: "m1"),
            MessageChannelPost(channelName: "ops", chatID: "chat_ops", messageID: "m2"),
            MessageChannelPost(channelName: "planning", chatID: "chat_planning", messageID: "m3"),
        ]

        #expect(ChannelPostLinks.firstPerChannel(posts).map(\.messageID) == ["m1", "m2"])
    }

    @Test func aMessageNamesEachCaptainAndPersonItMentionsOnce() {
        let blocks = RichMessageBlockParser.blocks(
            """
            [@Blippy](agent://agt_blippy) and [@Ada](user://usr_ada), see [#ops](chat://cht_ops).

            - [@Blippy](agent://agt_blippy) goes first
            """
        ) { _, _, _ in nil }

        #expect(
            ChannelMemberIDs(mentionedIn: blocks)
                == ChannelMemberIDs(agentIDs: ["agt_blippy"], userIDs: ["usr_ada"])
        )
    }

    @Test func aChannelOffersItsMembersLeaveAndEveryoneElseJoin() {
        #expect(titles(isMember: true) == ["Rename…", "Leave channel", "Archive channel"])
        #expect(titles(isMember: false) == ["Rename…", "Join channel", "Archive channel"])
    }

    @Test func aProjectNameSaysWhatIsWrongOnlyOnceTyped() {
        #expect(NewProjectFormView.issue("") == nil)
        #expect(NewProjectFormView.issue("launch-plans") == nil)
        #expect(NewProjectFormView.issue("launch!") == "Use letters, numbers, hyphens, or underscores.")
        #expect(NewProjectFormView.issue(String(repeating: "a", count: 33)) == "Use 32 characters or fewer.")
    }

    private func titles(isMember: Bool) -> [String] {
        ChatHeaderMenuAction.channel(isMember: isMember) { _ in }.map(\.title)
    }
}
