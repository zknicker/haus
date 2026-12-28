import Foundation
@testable import HausUI
import Testing

/// Which row shape each style gives a message, how rows group per style, and
/// what the assistant layout's turn times say.
struct TranscriptStyleTests {
    private typealias Fixture = TranscriptStyleFixture
    private static let tint = AgentTint(hex: "#7C5CFF")

    @Test func bubblesPutCaptainsAtTheStartAndPeopleAtTheEnd() {
        let style = TranscriptStyle.bubbles.owned(by: "agent-blippy", tint: Self.tint)
        let own = Fixture.message("m1", by: Fixture.person, at: 0)
        let peer = Fixture.message("m2", by: Fixture.peer, at: 5)
        let reply = Fixture.message("m3", by: Fixture.captain, at: 10)

        #expect(MessageRowLayout(style: style, message: own) == .personBubble(.own(Self.tint)))
        #expect(MessageRowLayout(style: style, message: peer) == .personBubble(.peer(Self.tint)))
        #expect(MessageRowLayout(style: style, message: reply) == .agentBubble)
    }

    @Test func aCaptainDMLeavesOnlyItsOwnCaptainUnlabeled() {
        let style = ChatKind.captainChat(
            AgentPresentation(id: Fixture.captain.id, name: "Blippy", avatarURL: nil, presence: .idle)
        ).transcriptStyle
        let guest = MessageAuthorPresentation(id: "agent-tiny", name: "Tiny", avatarURL: nil, kind: .captain)

        #expect(!style.labelsCaptain(of: Fixture.message("m1", by: Fixture.captain, at: 0)))
        #expect(style.labelsCaptain(of: Fixture.message("m2", by: guest, at: 5)))
        #expect(TranscriptStyle.bubbles.labelsCaptain(of: Fixture.message("m3", by: Fixture.captain, at: 9)))
    }

    @Test func aPendingSendIsTheViewersBubble() {
        let stranger = MessageAuthorPresentation(id: "viewer", name: "You", avatarURL: nil)
        let pending = Fixture.message("m1", by: stranger, at: 0, isPending: true)

        #expect(MessageRowLayout(style: .bubbles, message: pending) == .personBubble(.own(nil)))
    }

    @Test func aTaskChatSetsOnlyItsOwnAgentAsProse() {
        let style = TranscriptStyle.assistant.owned(by: "agent-blippy", tint: nil)
        let guest = MessageAuthorPresentation(id: "agent-tiny", name: "Tiny", avatarURL: nil, kind: .captain)

        #expect(MessageRowLayout(style: style, message: Fixture.message("m1", by: Fixture.captain, at: 0)) == .prose)
        #expect(MessageRowLayout(style: style, message: Fixture.message("m2", by: guest, at: 5)) == .agentBubble)
        #expect(MessageRowLayout(style: style, message: Fixture.message("m3", by: Fixture.person, at: 9)) == .personBubble(.own(nil)))
    }

    @Test func theSpeakerComesFromTheAuthorKindNotPresence() {
        let deletedCaptain = MessageAuthorPresentation(id: "agent-gone", name: "Deleted Captain", avatarURL: nil, kind: .captain)
        let personWithPresence = MessageAuthorPresentation(id: "user-x", name: "X", avatarURL: nil, presence: .idle)

        #expect(MessageRowLayout(style: .assistant, message: Fixture.message("m1", by: deletedCaptain, at: 0)) == .prose)
        #expect(MessageRowLayout(style: .bubbles, message: Fixture.message("m2", by: personWithPresence, at: 5)) == .personBubble(.peer(nil)))
    }

    @Test func everyChatIsBubblesAndACaptainsChatCarriesItsColour() {
        let captain = ChatKind.captainChat(ChatFixtures.cove)
        let person = ChatKind.humanDirectMessage(HumanPresentation(id: "u", name: "Mia", handle: nil, avatarURL: nil))

        #expect(
            captain.transcriptStyle
                == .bubbles.owned(by: ChatFixtures.cove.id, tint: ChatFixtures.cove.tint).namingOwner(false)
                .foldingExchanges(of: ChatFixtures.cove)
        )
        #expect(ChatKind.channel.transcriptStyle == .bubbles)
        #expect(!person.transcriptStyle.showsPeerNames)
        #expect(captain.composerPlace(title: "Cove").placeholder == "Reply")
        #expect(ChatKind.channel.composerPlace(title: "product").placeholder == "Message #product")
        #expect(person.composerPlace(title: "Mia").placeholder == "Message Mia")
    }

    @Test func bubblesLeadEachDayAndStackAnAuthorsRun() {
        let messages = [
            Fixture.message("m1", by: Fixture.person, at: 0),
            Fixture.message("m2", by: Fixture.person, at: 60),
            Fixture.message("m3", by: Fixture.captain, at: 120),
            Fixture.message("m4", by: Fixture.captain, at: 26 * 3_600),
        ]

        let entries = MessageTimelineProjection.entries(for: messages, style: .bubbles, calendar: Fixture.utc)

        #expect(entries.map(\.grouping.divider) == [.day, nil, nil, .day])
        #expect(entries.map(\.grouping.isContinuation) == [false, true, false, false])
        #expect(entries.map(\.topSpacing) == [0, 4, 22, 0])
    }

    @Test func theDenseWidthKeepsTheLayout() {
        let dense = TranscriptStyle.bubbles.atWidth(isDense: true)

        #expect(dense.layout == .bubbles)
        #expect(dense.isDense)
        #expect(TranscriptStyle.assistant.atWidth(isDense: true).layout == .assistant)
    }

    @Test func theAssistantTimesEachTurnAfterAPause() {
        let messages = [
            Fixture.message("m1", by: Fixture.person, at: 0),
            Fixture.message("m2", by: Fixture.captain, at: 30),
            Fixture.message("m3", by: Fixture.captain, at: 60),
            Fixture.message("m4", by: Fixture.person, at: 120),
            Fixture.message("m5", by: Fixture.captain, at: 150),
            Fixture.message("m6", by: Fixture.person, at: 20 * 60),
            Fixture.message("m7", by: Fixture.captain, at: 3 * 3_600),
        ]

        let entries = MessageTimelineProjection.entries(for: messages, style: .assistant, calendar: Fixture.utc)

        #expect(entries.map(\.grouping.divider) == [.time, nil, nil, nil, nil, .time, .time])
        #expect(entries.map(\.grouping.isContinuation) == [false, false, true, false, false, false, false])
        #expect(entries.map(\.topSpacing) == [0, 18, 12, 18, 18, 0, 0])
        #expect(entries.allSatisfy { $0.style == .assistant })
    }

    @Test func theAssistantTimesANewDayEvenMidTurn() {
        let late = Fixture.message("m1", by: Fixture.captain, at: 0)
        let next = Fixture.message("m2", by: Fixture.captain, at: 17 * 3_600)

        let grouping = TranscriptRowGrouping(next, after: late, style: .assistant, calendar: Fixture.utc)

        #expect(grouping.startsDay)
        #expect(grouping.divider == .time)
    }

    @Test func aShownReplyReferenceOpensItsOwnAssistantRow() {
        let parent = Fixture.message("m1", by: Fixture.captain, at: 0)
        let first = Fixture.message("m2", by: Fixture.person, at: 10, replyingTo: parent)
        let again = Fixture.message("m3", by: Fixture.person, at: 20, replyingTo: parent)

        let opening = TranscriptRowGrouping(first, after: parent, style: .assistant)
        let following = TranscriptRowGrouping(again, after: first, style: .assistant)

        #expect(opening.showsReplyReference)
        #expect(!opening.isContinuation)
        #expect(!following.showsReplyReference)
        #expect(following.isContinuation)
    }

    @Test func aStyleChangeChangesEveryEntry() {
        let messages = Fixture.history(turns: 4)

        let bubbles = MessageTimelineProjection.entries(for: messages, style: .bubbles, calendar: Fixture.utc)
        let assistant = MessageTimelineProjection.entries(for: messages, style: .assistant, calendar: Fixture.utc)

        #expect(Fixture.changedIDs(from: bubbles, to: assistant) == messages.map(\.id))
    }

    @Test func turnTimesReadTheTimeTodayAndTheDayBeforeIt() {
        let now = Fixture.start.addingTimeInterval(3 * 86_400)
        let title = { (offset: TimeInterval) in
            TranscriptTimeLabel.title(
                for: now.addingTimeInterval(offset),
                now: now,
                calendar: Fixture.utc,
                locale: Locale(identifier: "en_US")
            )
        }
        let today = title(-3_600)
        let yesterday = title(-86_400)

        #expect(!today.contains("Today"))
        #expect(today.contains(":"))
        #expect(yesterday.hasPrefix("Yesterday "))
    }

    @Test func theReadersOwnSendLandsAtTheTopWhenTheSettingIsOn() {
        let behavior = { (decision: MessageTimelineTailScroll, pending: Bool, toTop: Bool) in
            MessageTimelineTailScroll.behavior(
                decision: decision,
                isLatestPending: pending,
                scrollsNewMessagesToTop: toTop
            )
        }

        #expect(behavior(.animate, true, true) == .landAtTop)
        #expect(behavior(.animate, true, false) == .animateToNewest)
        #expect(behavior(.animate, false, true) == .followNewest)
        #expect(behavior(.ignore, false, true) == .stay)
        #expect(behavior(.snap, false, true) == .snapToNewest)
        #expect(!ScrollNewMessagesToTop.defaultValue)
    }
}
