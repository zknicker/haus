import Testing

@testable import NovaClient

@Test func newTabAppendsAtEndAndGoesInPlace() {
    var tabs = Tabs()
    tabs.reconcile([.home, .newTab, .chat("all"), .chat("product")])
    tabs.navigate(.open(.chat("all"), background: false))
    tabs.navigate(.select(0))
    tabs.navigate(.newTab)
    #expect(tabs.pages.map(\.destination) == [.home, .chat("all"), .newTab])
    #expect(tabs.active == 2)
    tabs.navigate(.go(.chat("product")))
    tabs.navigate(.back)
    #expect(tabs.current?.destination == .newTab)
    tabs.reconcile([.home, .newTab, .chat("all"), .chat("product")])
    #expect(tabs.pages.count == 3)
}

@Test func closingLastTabLeavesHomeAndReopens() {
    var tabs = Tabs()
    tabs.reconcile([.home, .newTab])
    tabs.navigate(.close(0))
    #expect(tabs.pages.map(\.destination) == [.home])
    #expect(!tabs.canReopen)
    tabs.navigate(.newTab)
    tabs.navigate(.close(0))
    tabs.navigate(.close(0))
    #expect(tabs.pages.map(\.destination) == [.home])
    tabs.navigate(.reopen)
    #expect(tabs.current?.destination == .newTab)
    #expect(tabs.pages.map(\.destination) == [.newTab, .home])
}
