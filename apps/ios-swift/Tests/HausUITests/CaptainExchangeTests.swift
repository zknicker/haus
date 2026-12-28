import CoreGraphics
import Foundation
import HausModels
@testable import HausUI
import Testing

/// What two Captains say to each other folds into one row in a Captain's chat.
@MainActor
struct CaptainExchangeTests {
    @Test func bothSidesLandInOneRowPlacedWhereTheFirstMessageWasSent() {
        let entries = entries([
            message("asked", by: zach, at: 0, sends: [post("question", to: tiny, at: 10)]),
            message("doubt", by: tiny, at: 20, sends: [post("approval", to: tiny, at: 30)]),
            message("answer", by: tiny, at: 40),
            message("done", by: blippy, at: 50),
        ])

        #expect(entries.map(\.id) == ["asked", "question", "done"])
        #expect(entries[1].exchange?.owner.name == "Blippy")
        #expect(entries[1].exchange?.other.name == "Tiny")
        #expect(entries[1].exchange?.lines.map(\.id) == ["question", "doubt", "approval", "answer"])
        #expect(entries[1].exchange?.receivedIDs == ["doubt", "answer"])
    }

    @Test func aNewRowStartsOnceThePersonOrTheOwnerSpeaks() {
        let entries = entries([
            message("t1", by: tiny, at: 0),
            message("b1", by: blippy, at: 10),
            message("t2", by: tiny, at: 20),
            message("z1", by: zach, at: 30),
            message("t3", by: tiny, at: 40),
        ])

        #expect(entries.map(\.id) == ["t1", "b1", "t2", "z1", "t3"])
        #expect(entries.map { $0.exchange != nil } == [true, false, true, false, true])
    }

    @Test func eachCaptainGetsTheirOwnRow() {
        let entries = entries([
            message("asked", by: zach, at: 0, sends: [post("q-tiny", to: tiny, at: 1), post("q-cove", to: cove, at: 2)]),
            message("a-cove", by: cove, at: 3),
            message("a-tiny", by: tiny, at: 4),
        ])

        #expect(entries.compactMap(\.exchange).map { $0.lines.map(\.id) } == [["q-tiny", "a-tiny"], ["q-cove", "a-cove"]])
    }

    @Test func aMessageAfterAnExchangeOpensItsOwnGroup() {
        let entries = entries([
            message("b1", by: blippy, at: 0, sends: [post("q", to: tiny, at: 10)]),
            message("b2", by: blippy, at: 20),
            message("b3", by: blippy, at: 30),
        ])

        #expect(entries.map(\.id) == ["b1", "q", "b2", "b3"])
        #expect(entries.map(\.grouping.isContinuation) == [false, false, false, true])
    }

    @Test func anArrivingMessageKeepsTheRowAndChangesIt() {
        let start = [message("asked", by: zach, at: 0, sends: [post("question", to: tiny, at: 10)])]
        let before = entries(start)
        let after = entries(start + [message("answer", by: tiny, at: 20)])

        #expect(before.map(\.id) == after.map(\.id))
        #expect(TranscriptStyleFixture.changedIDs(from: before, to: after) == ["question"])
    }

    @Test func aRowOnScreenReadsWhatItReceivedAndNothingItSent() {
        let projection = projection([
            message("asked", by: zach, at: 0, sends: [post("question", to: tiny, at: 10)]),
            message("doubt", by: tiny, at: 20),
            message("answer", by: tiny, at: 30),
        ])

        #expect(projection.messageIDs(inRows: ["question", "asked"]) == ["answer", "doubt", "asked"])
        #expect(projection.exchangeRow(holding: "answer")?.id == "question")
        #expect(projection.exchangeRow(holding: "asked") == nil)
    }

    @Test func openingAMessageOpensItsRowHoweverTheRowIsLed() throws {
        let exchange = try #require(entries([
            message("doubt", by: tiny, at: 20),
            message("answer", by: tiny, at: 30),
        ]).first?.exchange)

        #expect(!exchange.isOpen(in: []))
        #expect(exchange.isOpen(in: ["answer"]))
    }

    @Test func theClosedRowSaysTheLatestLineAndTheCount() throws {
        let one = try #require(entries([message("t1", by: tiny, at: 0, content: "- **Rows:** all\nmoved")]).first?.exchange)
        #expect(one.latest == "Rows: all moved")
        #expect(one.countLabel == "1 message")

        let two = try #require(entries([
            message("t1", by: tiny, at: 0),
            message("t2", by: tiny, at: 1, content: ""),
        ]).first?.exchange)
        #expect(two.latest == "Attachment")
        #expect(two.countLabel == "2 messages")
    }

    @Test func onlyACaptainsOwnChatFoldsExchangesAndHidesTheirLinks() {
        let posts = [
            MessageChannelPost(
                captain: .init(agentID: "tiny", content: "Is it real?", createdAt: start),
                channelName: "Tiny", chatID: "chat_tiny", messageID: "m1"
            ),
            MessageChannelPost(channelName: "ops", chatID: "chat_ops", messageID: "m2"),
        ]
        let asked = MessagePresentation(id: "asked", author: zach, content: "Ask Tiny", createdAt: start, channelPosts: posts)

        #expect(captainStyle.links(of: asked).map(\.messageID) == ["m2"])
        #expect(TranscriptStyle.assistant.owned(by: "blippy", tint: nil).links(of: asked).map(\.messageID) == ["m1", "m2"])
        #expect(ChatKind.channel.transcriptStyle.exchangeOwner == nil)
    }

    @Test func aRevealCentersOneMessageOfATallRow() {
        let landing = TranscriptPartLanding(
            rowMaxY: 2_000, part: CGRect(x: 0, y: 500, width: 300, height: 100),
            boundsHeight: 800, bottomClearance: 100, topClearance: 100, contentHeight: 3_000
        )
        #expect(landing.offsetY == 1_050)
    }

    @Test func aRevealReadsAnOversizedMessageFromItsTopAndStopsAtTheNewestEdge() {
        let tall = TranscriptPartLanding(
            rowMaxY: 2_000, part: CGRect(x: 0, y: 200, width: 300, height: 900),
            boundsHeight: 800, bottomClearance: 100, topClearance: 100, contentHeight: 3_000
        )
        #expect(tall.offsetY == 1_100)

        let newest = TranscriptPartLanding(
            rowMaxY: 200, part: CGRect(x: 0, y: 150, width: 300, height: 40),
            boundsHeight: 800, bottomClearance: 100, topClearance: 100, contentHeight: 3_000
        )
        #expect(newest.offsetY == -100)
    }

    private let start = Date(timeIntervalSince1970: 1_800_000_000)
    private let zach = MessageAuthorPresentation(id: "zach", name: "Zach", avatarURL: nil, isViewer: true)
    private let blippy = MessageAuthorPresentation(id: "blippy", name: "Blippy", avatarURL: nil, kind: .captain)
    private let tiny = MessageAuthorPresentation(id: "tiny", name: "Tiny", avatarURL: nil, kind: .captain)
    private let cove = MessageAuthorPresentation(id: "cove", name: "Cove", avatarURL: nil, kind: .captain)

    private var captainStyle: TranscriptStyle {
        ChatKind.captainChat(AgentPresentation(id: "blippy", name: "Blippy", avatarURL: nil, presence: .idle)).transcriptStyle
    }

    private func entries(_ messages: [MessagePresentation]) -> [MessageTimelineEntry] {
        MessageTimelineProjection.entries(for: messages, style: captainStyle, calendar: TranscriptStyleFixture.utc)
    }

    private func projection(_ messages: [MessagePresentation]) -> MessageTimelineProjection {
        let projection = MessageTimelineProjection()
        projection.update(messages, style: captainStyle)
        return projection
    }

    private func message(
        _ id: String,
        by author: MessageAuthorPresentation,
        at offset: TimeInterval,
        content: String = "Words",
        sends posts: [CaptainPostPresentation] = []
    ) -> MessagePresentation {
        MessagePresentation(
            id: id, author: author, content: content,
            createdAt: start.addingTimeInterval(offset), captainPosts: posts
        )
    }

    private func post(_ id: String, to recipient: MessageAuthorPresentation, at offset: TimeInterval) -> CaptainPostPresentation {
        CaptainPostPresentation(recipient: recipient, message: message(id, by: blippy, at: offset))
    }
}
