import Foundation
@testable import HausUI
import Testing

/// The regular-width stream: every author in one left-aligned layout, blocks
/// that continue within three minutes, and the dense rhythm between rows.
struct TranscriptStreamTests {
    private typealias Fixture = TranscriptStyleFixture

    @Test func regularWidthTurnsEveryPlaceIntoTheStream() {
        #expect(TranscriptStyle.assistant.atWidth(isDense: true) == .stream)
        #expect(TranscriptStyle.roster.atWidth(isDense: true) == .stream)
        #expect(TranscriptStyle.assistant.atWidth(isDense: false) == .assistant)
        #expect(TranscriptStyle.roster.atWidth(isDense: false) == .roster)
    }

    @Test func theStreamGivesTheReaderAndCaptainsTheSameRow() {
        let ask = Fixture.message("m1", by: Fixture.person, at: 0)
        let reply = Fixture.message("m2", by: Fixture.captain, at: 10)

        #expect(MessageRowLayout(style: .stream, message: ask) == .stream)
        #expect(MessageRowLayout(style: .stream, message: reply) == .stream)
    }

    @Test func aBlockContinuesWithinThreeMinutesAndBreaksAfter() {
        let first = Fixture.message("m1", by: Fixture.person, at: 0)
        let soon = Fixture.message("m2", by: Fixture.person, at: 170)
        let later = Fixture.message("m3", by: Fixture.person, at: 170 + 190)
        let entries = MessageTimelineProjection.entries(
            for: [first, soon, later],
            style: .stream,
            calendar: Fixture.utc
        )

        #expect(entries.map(\.grouping.isContinuation) == [false, true, false])
        #expect(entries.map(\.topSpacing) == [0, HausDensity.messageContinuationGap, HausDensity.messageGroupGap])
    }

    @Test func theStreamLeadsEachDayWithADayDivider() {
        let first = Fixture.message("m1", by: Fixture.person, at: 0)
        let reply = Fixture.message("m2", by: Fixture.captain, at: 60)
        let entries = MessageTimelineProjection.entries(for: [first, reply], style: .stream, calendar: Fixture.utc)

        #expect(entries.map(\.grouping.divider) == [.day, nil])
    }

    @Test func theTaskCardCountsMessagesOnlyOnceThereAreAny() {
        let empty = TaskPreviewPresentation(
            taskID: "t", chatID: "c", shortID: "k3mq7xta", title: "One", isArchived: false,
            messageCount: 0, unreadCount: 0, recentMessages: []
        )
        let one = TaskPreviewPresentation(
            taskID: "t", chatID: "c", shortID: "k3mq7xta", title: "One", isArchived: false,
            messageCount: 1, unreadCount: 2, recentMessages: []
        )

        #expect(empty.cardMessagesLabel == nil)
        #expect(one.cardMessagesLabel == "1 message")
        #expect(one.unreadLabel == "2 new")
    }
}
