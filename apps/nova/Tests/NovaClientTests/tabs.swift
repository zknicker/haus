import Testing
@testable import NovaClient

@Test func backgroundOpensKeepOrderAcrossBack() {
    var tabs = Tabs()
    tabs.reconcile(["all", "product", "automations", "gallery"])
    tabs.navigate(.go("product"))
    tabs.navigate(.open("automations", background: true))
    tabs.navigate(.back)
    tabs.navigate(.open("gallery", background: true))
    #expect(tabs.pages.map(\.id) == ["all", "automations", "gallery"])
    tabs.navigate(.go("product"))
    tabs.navigate(.open("all", background: true))
    #expect(tabs.pages.map(\.id) == ["product", "all", "automations", "gallery"])
    #expect(tabs.current?.id == "product")
}

@Test func closedTabsKeepReachableHistory() {
    var tabs = Tabs()
    tabs.reconcile(["all", "product", "automations", "gallery"])
    tabs.navigate(.open("gallery", background: false))
    tabs.navigate(.go("product"))
    tabs.navigate(.go("automations"))
    tabs.navigate(.back)
    tabs.navigate(.close(1))
    tabs.reconcile(["all", "product", "gallery"])
    tabs.navigate(.reopen)
    #expect(tabs.current?.id == "product")
    #expect(!tabs.canForward)
    tabs.navigate(.back)
    #expect(tabs.current?.id == "gallery")
    tabs.reconcile(["all", "product"])
    #expect(tabs.pages.map(\.id) == ["all"])
}
