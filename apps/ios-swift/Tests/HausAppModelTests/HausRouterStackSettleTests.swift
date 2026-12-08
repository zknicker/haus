import Testing
@testable import HausAppModel

/// A Back to a stacked tab's root shows the tab bar only once the leaving
/// screen has slid away, so that screen never passes under the bar.
@MainActor
@Suite("Router stack settle")
struct HausRouterStackSettleTests {
    private let channel = HausRoute.channel(chatID: "chat_product")
    private let task = HausRoute.task(taskID: "task_1")

    private func stacked(_ routes: [HausRoute]) -> HausRouter {
        let router = HausRouter()
        router.selectedTab = .home
        for route in routes { router.open(route) }
        router.stackAppeared(.home)
        return router
    }

    @Test("The stack's own Back to the root holds the bar until the stack settles")
    func stackBackHoldsTheBar() {
        let router = stacked([channel])
        #expect(router.setStackPath([], for: .home))
        #expect(router.path(.home).isEmpty)
        #expect(router.settlingStack == .home)
        #expect(!router.showsTabBar)

        router.settleStack(.home)
        #expect(router.settlingStack == nil)
        #expect(router.showsTabBar)
    }

    @Test("Another tab settling leaves the held bar alone")
    func otherTabSettleDoesNotRelease() {
        let router = stacked([channel])
        router.setStackPath([], for: .home)
        router.settleStack(.activity)
        #expect(router.settlingStack == .home)
        #expect(!router.showsTabBar)
    }

    @Test("A Back that stops short of the root holds nothing")
    func partialBackHoldsNothing() {
        let router = stacked([channel, task])
        router.setStackPath([channel], for: .home)
        #expect(router.settlingStack == nil)

        router.pop()
        #expect(router.settlingStack == .home)
        #expect(!router.showsTabBar)
    }

    @Test("The router's own pop to the root holds the bar like the stack's Back")
    func popToRootHoldsTheBar() {
        let router = stacked([channel, task])
        router.pop()
        #expect(router.settlingStack == nil)
        #expect(!router.showsTabBar)

        router.pop()
        #expect(router.path(.home).isEmpty)
        #expect(!router.showsTabBar)
        router.settleStack(.home)
        #expect(router.showsTabBar)
    }

    @Test("Split, a pop to the root never holds the bar")
    func splitPopHoldsNothing() {
        let router = HausRouter()
        router.layout = .split
        router.open(channel)
        router.pop()
        #expect(router.settlingStack == nil)
        #expect(router.showsTabBar)
    }

    @Test("A cancelled edge swipe writes no path, so nothing is held")
    func cancelledSwipeHoldsNothing() {
        let router = stacked([channel])
        #expect(router.settlingStack == nil)
        #expect(!router.showsTabBar)
        #expect(router.path(.home) == [channel])
    }

    @Test("A write the fold's unseen stack refuses holds nothing")
    func refusedWriteHoldsNothing() {
        let router = HausRouter()
        router.layout = .split
        router.open(channel)
        router.layout = .stack
        #expect(!router.setStackPath([], for: .home))
        #expect(router.settlingStack == nil)
    }
}
