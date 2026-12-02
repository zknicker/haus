import Testing
@testable import HausUI

/// The Home Inbox row states the open Decisions' count once, like the
/// desktop sidebar's Inbox link.
struct HomeInboxRowTests {
    @Test func labelNamesTheCountOnlyWhenDecisionsWait() {
        #expect(HomeInboxRow.accessibilityLabel(0) == "Inbox")
        #expect(HomeInboxRow.accessibilityLabel(1) == "Inbox, 1 Decision")
        #expect(HomeInboxRow.accessibilityLabel(3) == "Inbox, 3 Decisions")
    }
}
