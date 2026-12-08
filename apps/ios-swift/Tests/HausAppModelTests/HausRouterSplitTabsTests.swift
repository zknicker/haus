import HausModels
import Testing
@testable import HausAppModel

@MainActor
@Suite("Router: Search split")
struct HausRouterSplitTabsTests {
    @Test("Split, a hit opened inside Search replaces its selection and reveals the match")
    func searchSelection() {
        let router = HausRouter()
        router.layout = .split
        router.selectedTab = .search
        router.open(.channel(chatID: "chat_product", messageID: "msg_1"))
        #expect(router.selectedTab == .search)
        #expect(router.revealedMessageID(in: .chat("chat_product")) == "msg_1")
        #expect(router.visibleConversations == [.chat("chat_product")])

        router.open(.dm(chatID: "chat_dm", messageID: "msg_2"))
        #expect(router.path(.search) == [.dm(chatID: "chat_dm", messageID: "msg_2")])
        #expect(router.revealedMessageID(in: .chat("chat_dm")) == "msg_2")

        router.open(.work(.chat("chat_dm")))
        #expect(router.panes(.search) == .split(
            selection: .dm(chatID: "chat_dm", messageID: "msg_2"),
            stack: [.work(.chat("chat_dm"))]
        ))
        #expect(router.path(.home).isEmpty)
    }

    @Test("Search never takes an outside open, and settings open as a sheet")
    func searchOutsideOpens() {
        let router = HausRouter()
        router.layout = .split
        router.selectedTab = .search
        router.open(.driveFile(path: "notes.md"), from: .outside)
        #expect(router.selectedTab == .home)
        #expect(router.path(.home) == [.driveFile(path: "notes.md")])

        router.selectedTab = .search
        router.open(.settings(.people))
        #expect(router.selectedTab == .search)
        #expect(router.sheet == .settings)
        #expect(router.path(.search).isEmpty)

        router.selectedTab = .search
        router.open(.channel(chatID: "chat_product", messageID: "msg_1"), from: .outside)
        #expect(router.selectedTab == .home)
    }

    @Test("Folding makes each split selection the bottom of its stack, and unfolding splits it again")
    func foldRoundTrip() {
        let router = HausRouter()
        router.layout = .split
        router.selectedTab = .drive
        router.open(.driveFile(path: "projects/"))
        router.setSplitStack([.driveFile(path: "projects/notes.md")], for: .drive)
        router.selectedTab = .search
        router.open(.channel(chatID: "chat_product", messageID: "msg_1"))
        router.open(.work(.chat("chat_product")))
        let drive = router.path(.drive)
        let search = router.path(.search)

        router.layout = .stack
        #expect(router.panes(.drive) == .stack([.driveFile(path: "projects/"), .driveFile(path: "projects/notes.md")]))
        #expect(router.panes(.search) == .stack([.channel(chatID: "chat_product", messageID: "msg_1"), .work(.chat("chat_product"))]))
        #expect(router.topRoute == .work(.chat("chat_product")))
        router.pop()
        #expect(router.topRoute == .channel(chatID: "chat_product", messageID: "msg_1"))
        router.open(.work(.chat("chat_product")))

        router.layout = .split
        #expect(router.path(.drive) == drive)
        #expect(router.path(.search) == search)
        #expect(router.panes(.search) == .split(
            selection: .channel(chatID: "chat_product", messageID: "msg_1"),
            stack: [.work(.chat("chat_product"))]
        ))
    }
}
