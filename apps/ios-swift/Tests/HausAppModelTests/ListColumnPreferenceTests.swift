import Foundation
import HausModels
import Testing
@testable import HausAppModel

@MainActor
@Suite("List column preference")
struct ListColumnPreferenceTests {
    private let defaults = AppModelFixtures.defaults()

    @Test("A tab with nothing kept shows the full list")
    func defaultIsFull() {
        let preference = ListColumnPreference(userID: "user_1", defaults: defaults)

        #expect(preference.column(serverID: "srv_a", tab: .home) == .full)
        #expect(preference.column(serverID: nil, tab: .home) == .full)
    }

    @Test("Each Server keeps each tab's column across a relaunch")
    func perServerAcrossRelaunch() {
        let first = ListColumnPreference(userID: "user_1", defaults: defaults)
        first.save(.rail, serverID: "srv_a", tab: .home)
        first.save(.hidden, serverID: "srv_b", tab: .home)

        let relaunch = ListColumnPreference(userID: "user_1", defaults: defaults)

        #expect(relaunch.column(serverID: "srv_a", tab: .home) == .rail)
        #expect(relaunch.column(serverID: "srv_b", tab: .home) == .hidden)
        #expect(relaunch.column(serverID: "srv_c", tab: .home) == .full)
    }

    @Test("Hiding Search's list leaves Home's rail, and Search never inherits a rail")
    func perTab() {
        let preference = ListColumnPreference(userID: "user_1", defaults: defaults)
        preference.save(.rail, serverID: "srv_a", tab: .home)

        #expect(preference.column(serverID: "srv_a", tab: .search) == .full)

        preference.save(.hidden, serverID: "srv_a", tab: .search)

        #expect(preference.column(serverID: "srv_a", tab: .home) == .rail)
        #expect(preference.column(serverID: "srv_a", tab: .search) == .hidden)
        #expect(preference.column(serverID: "srv_a", tab: .projects) == .full)
    }

    @Test("Another user's columns are not this user's")
    func perUser() {
        ListColumnPreference(userID: "user_1", defaults: defaults).save(.rail, serverID: "srv_a", tab: .home)

        #expect(ListColumnPreference(userID: "user_2", defaults: defaults).column(serverID: "srv_a", tab: .home) == .full)
    }

    @Test("Columns encode by name and decode back, dropping what this build doesn't know")
    func encodeDecode() {
        let columns: [String: [HausTab: ListColumn]] = ["srv_a": [.home: .rail, .search: .hidden], "srv_b": [.tasks: .full]]

        #expect(ListColumnPreference.encode(columns) == [
            "srv_a": ["home": "rail", "search": "hidden"],
            "srv_b": ["tasks": "full"],
        ])
        #expect(ListColumnPreference.decode(ListColumnPreference.encode(columns)) == columns)
        #expect(ListColumnPreference.decode(["srv_a": ["home": "rail", "inbox": "rail", "tasks": "drawer"]]) == ["srv_a": [.home: .rail]])
        #expect(ListColumnPreference.decode(["srv_a": "rail"]).isEmpty)
        #expect(ListColumnPreference.decode(nil).isEmpty)
    }

    @Test("Clearing one Server keeps the others, and clearing all forgets every one")
    func clearing() {
        let preference = ListColumnPreference(userID: "user_1", defaults: defaults)
        preference.save(.rail, serverID: "srv_a", tab: .home)
        preference.save(.hidden, serverID: "srv_b", tab: .projects)

        preference.clear(serverID: "srv_a")

        #expect(ListColumnPreference(userID: "user_1", defaults: defaults).columns == ["srv_b": [.projects: .hidden]])

        preference.clearAll()

        #expect(ListColumnPreference(userID: "user_1", defaults: defaults).columns.isEmpty)
    }
}
