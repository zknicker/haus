import Foundation
import HausModels
import Testing
@testable import HausUI

@Suite("Home presentation")
struct HomePresentationTests {
    private let now = Date(timeIntervalSince1970: 1_800_000_000)

    @Test("A Captain keeps its tint across launches")
    func captainTintIsStable() {
        #expect(CaptainTint.index(for: "agent_blippy") == CaptainTint.index(for: "agent_blippy"))
        let indices = Set(["a", "b", "c", "d", "e", "f", "g", "h"].map(CaptainTint.index(for:)))
        #expect(indices.allSatisfy { CaptainTint.palette.indices.contains($0) })
        #expect(indices.count > 1)
    }

    @Test("Stopped and away Captains rest; idle, working, and failed ones do not")
    func restingCaptains() {
        #expect(CaptainTilePresentation.isResting(.stopped))
        #expect(CaptainTilePresentation.isResting(.offline))
        #expect(!CaptainTilePresentation.isResting(.idle))
        #expect(!CaptainTilePresentation.isResting(.working))
        #expect(!CaptainTilePresentation.isResting(.error))
    }

    @Test("A channel row's preview names its author; a DM's does not")
    func previewLine() {
        #expect(HomeRowPresentation.preview("shipping it **today**", author: "Mia") == "Mia: shipping it today")
        #expect(HomeRowPresentation.preview("Mock board is up.", author: nil) == "Mock board is up.")
        #expect(HomeRowPresentation.preview("", author: nil) == "Attachment")
    }

    @Test("A Task row speaks its age at the end of its meta; every row trails its age")
    func timePlacement() {
        let task = row(time: now.addingTimeInterval(-3_600), placement: .meta, subtitle: "Blippy · HAUS-41")
        #expect(task.meta(now: now) == "Blippy · HAUS-41 · 1h")
        #expect(task.age(now: now) == "1h")

        let chat = row(time: now.addingTimeInterval(-120), placement: .trailing, subtitle: "Opened HAUS-41")
        #expect(chat.meta(now: now) == "Opened HAUS-41")
        #expect(chat.age(now: now) == "2m")

        #expect(row(time: nil).age(now: now) == nil)
    }

    @Test("Mark read is offered only on an unread row")
    func markReadNeedsUnread() {
        #expect(row(isUnread: false).markReadChatID == nil)
        #expect(row(isUnread: true).markReadChatID == "chat_1")
    }

    @Test("A channel row opens its chat, trails when it last moved, and speaks that it is unread")
    func channelRow() {
        let quiet = HomeRowPresentation.channel(
            chatID: "chat_ops", name: "ops", lastActivityAt: now.addingTimeInterval(-120), isUnread: false
        )
        let unread = HomeRowPresentation.channel(
            chatID: "chat_ops", name: "ops", lastActivityAt: now, isUnread: true
        )

        #expect(quiet.title == "ops")
        #expect(quiet.target == .chat("chat_ops"))
        #expect(quiet.age(now: now) == "2m")
        #expect(quiet.accessibilityValue(now: now).isEmpty)
        #expect(quiet.markReadChatID == nil)
        #expect(unread.accessibilityValue(now: now) == "Unread")
        #expect(unread.markReadChatID == "chat_ops")
    }

    private func row(
        time: Date? = nil,
        placement: HomeRowPresentation.TimePlacement = .trailing,
        subtitle: String = "",
        isUnread: Bool = false
    ) -> HomeRowPresentation {
        HomeRowPresentation(
            id: "row",
            lead: .task(.disc(.active(.working))),
            title: "Row",
            subtitle: subtitle,
            time: time,
            timePlacement: placement,
            isUnread: isUnread,
            target: .chat("chat_1"),
            markReadChatID: "chat_1"
        )
    }
}
