import HausModels
import Testing
@testable import HausAppModel

@MainActor
@Suite("Router: Drive, Settings and Search")
struct HausRouterDriveSearchTests {
    @Test("Drive opened inside the Drive tab stacks there")
    func driveHoldsItsFolders() {
        let router = HausRouter()
        router.selectedTab = .drive
        router.open(.driveFile(path: "projects/"))
        router.open(.driveFile(path: "projects/notes.md"))
        #expect(router.selectedTab == .drive)
        #expect(router.path(.drive) == [.driveFile(path: "projects/"), .driveFile(path: "projects/notes.md")])
        #expect(router.path(.home).isEmpty)
    }

    @Test("Split, a folder or file replaces Drive's selection")
    func driveSplitSelects() {
        let router = HausRouter()
        router.layout = .split
        router.selectedTab = .drive
        router.open(.driveFile(path: "projects/"))
        router.open(.driveFile(path: "notes.md"))
        #expect(router.panes(.drive) == .split(selection: .driveFile(path: "notes.md"), stack: []))
    }

    @Test("A settings route opens the Settings sheet on that screen, from any tab")
    func settingsAreASheet() {
        let router = HausRouter()
        router.selectedTab = .tasks
        router.open(.settings(.people), from: .outside)
        #expect(router.sheet == .settings)
        #expect(router.settingsPath == [.people])
        #expect(router.selectedTab == .tasks)
        #expect(HausTab.allCases.allSatisfy { router.path($0).isEmpty })

        router.openSettings()
        #expect(router.settingsPath.isEmpty)
        #expect(router.sheet == .settings)
    }

    @Test("The Captain profile is a sheet")
    func captainProfileSheet() {
        let router = HausRouter()
        router.openCaptainProfile("agent_1")
        #expect(router.sheet == .captainProfile(agentID: "agent_1"))
    }

    @Test("Another Server closes Settings and forgets their screens")
    func settingsResetOnServerSwitch() {
        let router = HausRouter()
        router.adopt(serverID: "srv_a")
        router.open(.settings(.captains))
        router.adopt(serverID: "srv_b")
        #expect(router.sheet == nil)
        #expect(router.settingsPath.isEmpty)
    }

    @Test("Closing Search returns to the tab it was opened from")
    func closeSearchReturns() {
        let router = HausRouter()
        router.selectedTab = .activity
        router.selectedTab = .search
        router.closeSearch()
        #expect(router.selectedTab == .activity)

        router.selectedTab = .drive
        router.selectedTab = .search
        router.selectedTab = .search
        router.closeSearch()
        #expect(router.selectedTab == .drive)
    }

    @Test("Closing Search with nothing before it lands in Home")
    func closeSearchDefaultsHome() {
        let router = HausRouter()
        router.selectedTab = .search
        router.closeSearch()
        #expect(router.selectedTab == .home)
    }
}
