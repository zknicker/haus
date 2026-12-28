import Foundation
@testable import HausUI
import Testing

/// A bubble's geometry, the fills and inks it draws from a Captain's colour,
/// and the caption over a reply's quote.
struct TranscriptBubbleTests {
    @Test func aBubblesCornerIsItsPaddingPlusHalfALine() {
        #expect(TranscriptBubbleMetrics.radius(lineHeight: 22) == HausDesignTokens.bubblePaddingBlock + 11)
        #expect(TranscriptBubbleMetrics.radius(lineHeight: 30) == HausDesignTokens.bubblePaddingBlock + 15)
    }

    @Test func aBubbleHugsShortWordsAndWrapsAtItsShareOfTheRow() {
        #expect(TranscriptBubbleColumn.width(ideal: 120, available: 400) == 120)
        #expect(TranscriptBubbleColumn.width(ideal: 900, available: 400) == 300)
        #expect(TranscriptBubbleColumn.width(ideal: 2_000, available: 1_200) == TranscriptBubbleMetrics.maxWidth)
    }

    @Test func mixingInOKLabKeepsTheEndsAndLandsBetweenThem() {
        let black = HausSwatch(0x000000)
        let white = HausSwatch(0xFFFFFF)

        #expect(white.mixed(with: black, by: 1) == white)
        #expect(white.mixed(with: black, by: 0) == black)
        #expect(white.oklabLightness > 0.99)
        let half = white.mixed(with: black, by: 0.5)
        #expect(half.oklabLightness > 0.49 && half.oklabLightness < 0.51)
    }

    @Test func theViewersBubblePicksItsInkFromTheFill() {
        #expect(TranscriptTint.selfScheme(AgentTint(hex: "#F5D90A")) == .light)
        #expect(TranscriptTint.selfScheme(AgentTint(hex: "#3E63DD")) == .dark)
        #expect(TranscriptTint.selfScheme(nil) == .dark)
    }

    @Test(arguments: ["#F5D90A", "#00FFFF", "#8E4EC6"])
    func codeInTheViewersBubbleIsADarkerShadeOfIt(hex: String) {
        let tint = AgentTint(hex: hex)
        let fill = TranscriptTint.selfFill(tint).light.oklabLightness
        let code = TranscriptTint.selfCodeFill(tint).light.oklabLightness

        #expect(abs(fill - code - 0.065) < 0.01)
    }

    @Test func codeInANearBlackBubbleIsLighter() {
        let code = TranscriptTint.selfCodeFill(AgentTint(hex: "#000000")).light

        #expect(abs(code.oklabLightness - 0.18) < 0.01)
    }

    @Test func aPeersBubbleIsAQuietWashOfTheTint() {
        let peer = TranscriptTint.peerFill(AgentTint(hex: "#E5484D"))
        let neutral = HausDesignTokens.defaultFill

        #expect(peer.light != neutral.light)
        #expect(abs(peer.light.oklabLightness - neutral.light.oklabLightness) < 0.1)
    }

    @Test(arguments: ["#ffffff", "#000000", "#ffcb38", "#00ffff", "#251049", "#888888"])
    func captainInkContrastsWithoutChangingFills(hex: String) {
        let tint = AgentTint(hex: hex)
        let ink = TranscriptTint.nameInk(tint)
        #expect(ink.light.contrast(with: HausTone.canvas.light) >= 4.5)
        #expect(ink.dark.contrast(with: HausTone.canvas.dark) >= 4.5)
        #expect(TranscriptTint.selfFill(tint) == tint.tone)
    }

    @Test func aCaptainsNameLeansTowardTheInk() {
        let ink = TranscriptTint.nameInk(AgentTint(hex: "#3E63DD"))

        #expect(ink.dark.oklabLightness > ink.light.oklabLightness)
    }

    @Test func theReplyCaptionNamesTheViewerAsYou() {
        let viewer = MessageAuthorPresentation(id: "u1", name: "Zach", avatarURL: nil, isViewer: true)
        let blippy = MessageAuthorPresentation(id: "a1", name: "Blippy", avatarURL: nil, kind: .captain)
        let mia = MessageAuthorPresentation(id: "u2", name: "Mia", avatarURL: nil)

        #expect(TranscriptReplyQuote.caption(author: viewer, parent: blippy) == "You replied to Blippy")
        #expect(TranscriptReplyQuote.caption(author: blippy, parent: viewer) == "Blippy replied to you")
        #expect(TranscriptReplyQuote.caption(author: viewer, parent: viewer) == "You replied to yourself")
        #expect(TranscriptReplyQuote.caption(author: blippy, parent: mia) == "Blippy replied to Mia")
        #expect(TranscriptReplyQuote.predicate(author: blippy, parent: viewer) == "replied to you")
        #expect(TranscriptReplyQuote.predicate(author: mia, parent: blippy) == "replied to Blippy")
    }

    @Test func aResolvedDecisionSaysItsAnswerThenWhoSettledIt() {
        let blippy = MessageAuthorPresentation(id: "a1", name: "Blippy", avatarURL: nil, kind: .captain)
        func card(_ state: DecisionCardState) -> DecisionCardPresentation {
            DecisionCardPresentation(
                decisionID: "dcs_1", question: "Which?", evidence: "", options: ["Top two only"],
                recommendedIndex: 0, addresseeName: "Zach", asker: blippy, due: nil, state: state
            )
        }

        #expect(card(.open(isAddressee: true)).resolution == nil)
        #expect(card(.answered("Top two only")).resolution?.line == "Top two only · Answered by Zach")
        #expect(card(.answered(nil)).resolution?.line == "Answered by Zach")
        #expect(card(.withdrawn).resolution?.line == "Withdrawn by Blippy")
        #expect(card(.closed("Zach left the Server")).resolution?.line == "Closed: Zach left the Server")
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
