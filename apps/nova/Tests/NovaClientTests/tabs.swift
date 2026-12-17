import Testing

@testable import NovaClient

@Test func backgroundOpensKeepOrderAcrossBack() {
    var tabs = Tabs()
    tabs.reconcile([.chat("all"), .chat("product"), .chat("automations"), .chat("gallery")])
    tabs.navigate(.go(.chat("product")))
    tabs.navigate(.open(.chat("automations"), background: true))
    tabs.navigate(.back)
    tabs.navigate(.open(.chat("gallery"), background: true))
    #expect(tabs.pages.map(\.destination) == [.chat("all"), .chat("automations"), .chat("gallery")])
    tabs.navigate(.go(.chat("product")))
    tabs.navigate(.open(.chat("all"), background: true))
    #expect(
        tabs.pages.map(\.destination) == [
            .chat("product"), .chat("all"), .chat("automations"), .chat("gallery"),
        ])
    #expect(tabs.current?.destination == .chat("product"))
}

@Test func closedTabsKeepReachableHistory() {
    var tabs = Tabs()
    tabs.reconcile([.chat("all"), .chat("product"), .chat("automations"), .chat("gallery")])
    tabs.navigate(.open(.chat("gallery"), background: false))
    tabs.navigate(.go(.chat("product")))
    tabs.navigate(.go(.chat("automations")))
    tabs.navigate(.back)
    tabs.navigate(.close(1))
    tabs.reconcile([.chat("all"), .chat("product"), .chat("gallery")])
    tabs.navigate(.reopen)
    #expect(tabs.current?.destination == .chat("product"))
    #expect(!tabs.canForward)
    tabs.navigate(.back)
    #expect(tabs.current?.destination == .chat("gallery"))
    tabs.reconcile([.chat("all"), .chat("product")])
    #expect(tabs.pages.map(\.destination) == [.chat("all")])
}
