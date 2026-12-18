import Testing

@testable import NovaClient

private func tabs() -> Tabs {
    var tabs = Tabs()
    tabs.reconcile([.chat("a"), .chat("b"), .chat("c"), .chat("d")])
    for id in ["b", "c", "d"] { tabs.navigate(.open(.chat(id), background: true)) }
    return tabs
}

@Test func movingAnotherTabKeepsTheActiveTab() {
    var tabs = tabs()
    tabs.navigate(.select(1))
    let active = tabs.current?.id
    tabs.navigate(.move(from: 3, to: 0))
    #expect(tabs.pages.map(\.destination) == [.chat("d"), .chat("a"), .chat("b"), .chat("c")])
    #expect(tabs.active == 2 && tabs.current?.id == active)
}

@Test func movingTheActiveTabFollowsIt() {
    var tabs = tabs()
    tabs.navigate(.select(0))
    tabs.navigate(.go(.home))
    tabs.navigate(.move(from: 0, to: 2))
    #expect(tabs.pages.map(\.destination) == [.chat("b"), .chat("c"), .home, .chat("d")])
    #expect(tabs.active == 2 && tabs.current?.destination == .home)
    #expect(tabs.canBack)
}

@Test func invalidMovesChangeNothing() {
    var tabs = tabs()
    let ids = tabs.pages.map(\.id)
    tabs.navigate(.move(from: 1, to: 1))
    tabs.navigate(.move(from: -1, to: 2))
    tabs.navigate(.move(from: 0, to: 4))
    #expect(tabs.pages.map(\.id) == ids)
}
