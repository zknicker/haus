import Foundation
import Testing

@testable import NovaClient

private let all: [Destination] = [.home, .chat("all"), .chat("product"), .chat("gallery")]

@Test func snapshotRoundTripsHistoryAndSelection() throws {
    var tabs = Tabs()
    tabs.reconcile(all)
    tabs.navigate(.go(.chat("product")))
    tabs.navigate(.open(.chat("gallery"), background: false))
    let data = try JSONEncoder().encode(tabs.snapshot)
    var restored = Tabs()
    restored.restore(try JSONDecoder().decode(Tabs.Snapshot.self, from: data), available: all)
    #expect(restored.pages.map(\.id) == tabs.pages.map(\.id))
    #expect(restored.active == 1)
    restored.navigate(.select(0))
    #expect(restored.canBack)
}

@Test func restorePrunesUnavailableAndRepairsBadState() {
    var tabs = Tabs()
    tabs.reconcile(all)
    tabs.navigate(.go(.chat("product")))
    tabs.navigate(.open(.chat("gallery"), background: false))
    var snapshot = tabs.snapshot
    snapshot.pages.append(snapshot.pages[0])
    snapshot.active = 9
    var restored = Tabs()
    restored.restore(snapshot, available: [.home, .chat("gallery")])
    #expect(restored.pages.map(\.destination) == [.chat("gallery")])
    #expect(!restored.canBack)
    restored.restore(Tabs.Snapshot(pages: [], active: -1), available: all)
    #expect(restored.pages.map(\.destination) == [.home])
}

@Test func detachKeepsIdentityAndFallsBackToHome() throws {
    var source = Tabs()
    source.reconcile(all)
    source.navigate(.go(.chat("product")))
    let page = try #require(source.current)
    var target = Tabs()
    target.reconcile(all)
    let detached = source.detach(page.id)
    let moved = try #require(detached)
    #expect(source.pages.map(\.destination) == [.home])
    target.adopt(moved, at: 99, available: [.home, .chat("product")])
    #expect(target.pages.map(\.id) == [target.pages[0].id, page.id])
    #expect(target.active == 1 && target.canBack)
    #expect(source.detach(page.id) == nil)
}

@MainActor @Test func moveRejectsUnavailableConversations() {
    let source = Conversation(port: 1), target = Conversation(port: 1)
    let id = source.tabs.pages.first?.id ?? UUID()
    #expect(!source.moveTab(id: id, to: target, at: 0))
    #expect(!source.moveTab(id: id, to: source, at: 0))
}
