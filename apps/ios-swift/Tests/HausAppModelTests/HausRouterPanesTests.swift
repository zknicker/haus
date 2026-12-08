import HausModels
import Testing
@testable import HausAppModel

@MainActor
@Suite("Router panes")
struct HausRouterPanesTests {
    @Test("Folding and unfolding keep every stack and what is open")
    func layoutChangeKeepsStacks() {
        let router = HausRouter()
        router.selectedTab = .activity
        router.open(.channel(chatID: "chat_product"))
        router.open(.task(taskID: "task_1"))
        router.open(.work(.task("task_1")))
        router.open(.dm(chatID: "chat_dm"), from: .outside)
        let projects = router.path(.activity)
        let home = router.path(.home)

        router.layout = .split
        #expect(router.path(.activity) == projects)
        #expect(router.path(.home) == home)
        #expect(router.selectedTab == .home)

        router.layout = .stack
        #expect(router.panes(.activity) == .stack(projects))
        #expect(router.panes(.home) == .stack(home))
    }

    @Test("Compact width stacks every tab; regular width splits every tab")
    func panesPerLayout() {
        let router = HausRouter()
        router.open(.channel(chatID: "chat_product"), from: .outside)
        router.selectedTab = .drive
        router.open(.driveFile(path: "notes.md"))
        #expect(router.panes(.home) == .stack([.channel(chatID: "chat_product")]))
        #expect(router.panes(.drive) == .stack([.driveFile(path: "notes.md")]))
        #expect(router.panes(.activity) == .stack([]))
        #expect(router.panes(.search) == .stack([]))

        router.layout = .split
        #expect(router.panes(.home) == .split(selection: .channel(chatID: "chat_product"), stack: []))
        #expect(router.panes(.drive) == .split(selection: .driveFile(path: "notes.md"), stack: []))
        #expect(router.panes(.tasks) == .split(selection: nil, stack: []))
        #expect(router.panes(.activity) == .split(selection: nil, stack: []))
        #expect(router.panes(.search) == .split(selection: nil, stack: []))
        #expect(HausTab.allCases.allSatisfy { tab in
            if case .split = router.panes(tab) { true } else { false }
        })
    }

    @Test("Split, a conversation opened inside replaces the selection; anything else stacks over it")
    func splitOpens() {
        let router = HausRouter()
        router.layout = .split
        router.selectedTab = .activity
        router.open(.channel(chatID: "chat_product"))
        router.open(.channel(chatID: "chat_haus"))
        #expect(router.path(.activity) == [.channel(chatID: "chat_haus")])

        router.open(.work(.chat("chat_haus")))
        router.open(.driveFile(path: "notes.md"))
        #expect(router.panes(.activity) == .split(
            selection: .channel(chatID: "chat_haus"),
            stack: [.work(.chat("chat_haus")), .driveFile(path: "notes.md")]
        ))

        router.open(.task(taskID: "task_1"))
        #expect(router.path(.activity) == [.task(taskID: "task_1")])
    }

    @Test("The content pane's stack writes back over the selection")
    func splitStackWrites() {
        let router = HausRouter()
        router.layout = .split
        router.selectedTab = .activity
        router.setPath([.channel(chatID: "c"), .work(.chat("c"))], for: .activity)
        #expect(router.panes(.activity) == .split(selection: .channel(chatID: "c"), stack: [.work(.chat("c"))]))

        router.setSplitStack([.work(.chat("c")), .driveFile(path: "notes.md")], for: .activity)
        #expect(router.path(.activity).count == 3)

        router.setSplitStack([], for: .activity)
        #expect(router.path(.activity) == [.channel(chatID: "c")])

        router.setPath([], for: .activity)
        router.setSplitStack([.task(taskID: "task_1")], for: .activity)
        #expect(router.path(.activity).isEmpty)
    }

    @Test("Split, the top of the selected tab's stack is the visible conversation")
    func visibleInSplit() {
        let router = HausRouter()
        router.open(.task(taskID: "task_1"), from: .outside)
        router.layout = .split
        #expect(router.visibleConversations == [.task("task_1")])
        router.open(.work(.task("task_1")))
        #expect(router.visibleConversations.isEmpty)
        router.pop()
        #expect(router.visibleConversations == [.task("task_1")])
    }
}
