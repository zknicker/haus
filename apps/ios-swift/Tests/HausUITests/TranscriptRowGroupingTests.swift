import Foundation
@testable import HausUI
import Testing

/// How a bubble row joins the row above, after desktop's
/// `transcript-row-adjacency.ts`: the same author within five minutes follows
/// without a name, and a follow-up reply to the same parent shares the quote above.
struct TranscriptRowGroupingTests {
    @Test func firstReplyShowsItsQuoteAndOpensANewRun() {
        let parent = message("m1", by: zach)
        let reply = message("m2", by: blippy, replyingTo: parent, at: 10)

        let grouping = TranscriptRowGrouping(reply, after: parent)

        #expect(grouping.showsReplyReference)
        #expect(!grouping.isContinuation)
    }

    @Test func sameAuthorFollowUpToTheSameParentSharesTheQuote() {
        let parent = message("m1", by: zach)
        let first = message("m2", by: blippy, replyingTo: parent, at: 10)
        let second = message("m3", by: blippy, replyingTo: parent, at: 20)

        let grouping = TranscriptRowGrouping(second, after: first)

        #expect(!grouping.showsReplyReference)
        #expect(grouping.isContinuation)
    }

    @Test func aFollowUpToADifferentParentQuotesItAndReopensItsAuthor() {
        let parent = message("m1", by: zach)
        let other = message("m0", by: zach)
        let first = message("m2", by: blippy, replyingTo: parent, at: 10)
        let second = message("m3", by: blippy, replyingTo: other, at: 20)

        let grouping = TranscriptRowGrouping(second, after: first)

        #expect(grouping.showsReplyReference)
        #expect(!grouping.isContinuation)
    }

    @Test func aReplyAfterItsAuthorsPlainMessageReopensItsAuthor() {
        let parent = message("m1", by: zach)
        let plain = message("m2", by: blippy, at: 10)
        let reply = message("m3", by: blippy, replyingTo: parent, at: 20)

        let grouping = TranscriptRowGrouping(reply, after: plain)

        #expect(grouping.showsReplyReference)
        #expect(!grouping.isContinuation)
    }

    @Test func aDifferentAuthorReplyingToTheSameParentQuotesIt() {
        let parent = message("m1", by: zach)
        let first = message("m2", by: blippy, replyingTo: parent, at: 10)
        let second = message("m3", by: tiny, replyingTo: parent, at: 20)

        let grouping = TranscriptRowGrouping(second, after: first)

        #expect(grouping.showsReplyReference)
        #expect(!grouping.isContinuation)
    }

    @Test func aLateFollowUpStartsANewRunAndQuotesAgain() {
        let parent = message("m1", by: zach)
        let first = message("m2", by: blippy, replyingTo: parent, at: 10)
        let second = message("m3", by: blippy, replyingTo: parent, at: 10 + 6 * 60)

        let grouping = TranscriptRowGrouping(second, after: first)

        #expect(grouping.showsReplyReference)
        #expect(!grouping.isContinuation)
    }

    @Test func aPlainMessageFollowsItsAuthorsReply() {
        let parent = message("m1", by: zach)
        let reply = message("m2", by: blippy, replyingTo: parent, at: 10)
        let plain = message("m3", by: blippy, at: 20)

        #expect(TranscriptRowGrouping(plain, after: reply).isContinuation)
    }

    @Test func plainMessagesFromOneAuthorGroupWithinFiveMinutes() {
        let first = message("m1", by: blippy)
        let second = message("m2", by: blippy, at: 5 * 60)
        let third = message("m3", by: blippy, at: 10 * 60 + 1)

        #expect(TranscriptRowGrouping(second, after: first).isContinuation)
        #expect(!TranscriptRowGrouping(third, after: second).isContinuation)
        #expect(!TranscriptRowGrouping(second, after: first).showsReplyReference)
    }

    @Test func theFirstRowShowsItsQuote() {
        let parent = message("m1", by: zach)
        let reply = message("m2", by: blippy, replyingTo: parent)

        let grouping = TranscriptRowGrouping(reply, after: nil)

        #expect(grouping.showsReplyReference)
        #expect(!grouping.isContinuation)
    }
}

private let start = Date(timeIntervalSince1970: 1_800_000_000)
private let zach = MessageAuthorPresentation(id: "user-zach", name: "Zach", avatarURL: nil)
private let blippy = MessageAuthorPresentation(id: "agent-blippy", name: "Blippy", avatarURL: nil)
private let tiny = MessageAuthorPresentation(id: "agent-tiny", name: "Tiny", avatarURL: nil)

private func message(
    _ id: String,
    by author: MessageAuthorPresentation,
    replyingTo parent: MessagePresentation? = nil,
    at offset: TimeInterval = 0
) -> MessagePresentation {
    MessagePresentation(
        id: id,
        author: author,
        content: "Message \(id)",
        createdAt: start.addingTimeInterval(offset),
        inlineReply: parent.map {
            MessageReplyReferencePresentation(
                id: $0.id,
                author: $0.author,
                content: $0.content,
                createdAt: $0.createdAt
            )
        }
    )
}
