import Foundation
import HausModels
import Testing
@testable import HausUI

struct ListRailsTests {
    private let now = Date(timeIntervalSince1970: 1_800_000_000)
    private let piper = CaptainIdentity(id: "agent_piper", name: "Piper", avatarURL: nil)
    private let juniper = CaptainIdentity(id: "agent_juniper", name: "Juniper", avatarURL: nil)
    private let zero = CaptainIdentity(id: "agent_zero", name: "Zero", avatarURL: nil)

    @Test func conversationsListEveryCaptainThenTheProjectsWithUnreadDotsAndTheSelection() {
        let captains = [
            CaptainTilePresentation(captain: piper, isWorking: true, isUnread: true, isResting: false),
            CaptainTilePresentation(captain: juniper, isWorking: false, isUnread: false, isResting: false),
            CaptainTilePresentation(captain: zero, isWorking: false, isUnread: false, isResting: true),
        ]
        let projects = [projectRow("chat_all", isAll: true), projectRow("chat_finance", isUnread: true)]

        let groups = ListRails.conversations(captains: captains, projects: projects, selected: .chat("chat_finance"))

        #expect(groups.count == 2)
        #expect(groups[0].map(\.target) == [.captain(piper.id), .captain(juniper.id), .captain(zero.id)])
        #expect(groups[0].map(\.label) == ["Piper", "Juniper", "Zero"])
        #expect(groups[0][0].mark == .captain(piper, isWorking: true))
        #expect(groups[0].map(\.isUnread) == [true, false, false])
        #expect(groups[1].map(\.target) == [.chat("chat_all"), .chat("chat_finance")])
        #expect(groups[1].map(\.isUnread) == [false, true])
        #expect(groups[1].allSatisfy { if case .project = $0.mark { true } else { false } })
        #expect(groups.joined().filter(\.isSelected).map(\.target) == [.chat("chat_finance")])
    }

    @Test func projectsRailFollowsTheListsFilterAndHomesKeepsItsListOrder() {
        let projects = [
            projectRow("chat_all", isAll: true),
            projectRow("chat_finance", isUnread: true),
            projectRow("chat_ops"),
        ]

        let unread = ListRails.conversations(
            captains: [],
            projects: projects,
            filter: ProjectsFilter(scope: .unread),
            selected: nil
        )
        let home = ListRails.conversations(captains: [], projects: projects, filter: nil, selected: nil)

        #expect(unread[1].map(\.target) == [.chat("chat_finance")])
        #expect(home[1].map(\.target) == [.chat("chat_all"), .chat("chat_finance"), .chat("chat_ops")])
    }

    @Test func conversationsMarkTheCaptainWhoseDMTheDetailShows() {
        let captains = [CaptainTilePresentation(captain: piper, isWorking: false, isUnread: false, isResting: false)]

        let shown = ListRails.conversations(captains: captains, projects: [], selected: .captain(piper.id))
        let elsewhere = ListRails.conversations(captains: captains, projects: [], selected: nil)

        #expect(shown[0].map(\.isSelected) == [true])
        #expect(elsewhere.joined().allSatisfy { !$0.isSelected })
    }

    @Test func tasksKeepTheCaptainsAndProjectsWithADotOnEachOwnerOfAnOpenTask() {
        let captains = [
            CaptainTilePresentation(captain: piper, isWorking: false, isUnread: false, isResting: false),
            CaptainTilePresentation(captain: juniper, isWorking: false, isUnread: false, isResting: false),
            CaptainTilePresentation(captain: zero, isWorking: false, isUnread: false, isResting: false),
        ]
        let projects = [
            projectRow("chat_product", projectID: "prj_product"),
            projectRow("chat_ops", projectID: "prj_ops"),
            projectRow("chat_quiet", projectID: "prj_quiet"),
        ]
        let content = TaskListContent(
            tasks: [
                task("idle", captainID: piper.id, projectID: "prj_ops"),
                task("working", activity: .working, captainID: juniper.id, projectID: "prj_product"),
                task("also-idle", captainID: juniper.id, projectID: "prj_product"),
                task("done", archivedAt: now, captainID: zero.id, projectID: "prj_quiet"),
            ],
            viewerUserID: "user_me"
        )

        let groups = ListRails.tasks(captains: captains, projects: projects, content: content, view: .all, selected: nil)

        #expect(groups[0].map(\.target) == [.captain(piper.id), .captain(juniper.id), .captain(zero.id)])
        #expect(groups[0].map(\.activity) == [.open, .working, nil])
        #expect(groups[1].map(\.target) == [.chat("chat_product"), .chat("chat_ops"), .chat("chat_quiet")])
        #expect(groups[1].map(\.activity) == [.working, .open, nil])
    }

    @Test func tasksDrawNoActivityUntilTheListLoads() {
        let captains = [CaptainTilePresentation(captain: piper, isWorking: false, isUnread: false, isResting: false)]
        let content = TaskListContent(tasks: nil, viewerUserID: "user_me")

        let groups = ListRails.tasks(captains: captains, projects: [], content: content, view: .mine, selected: nil)

        #expect(groups.joined().allSatisfy { $0.activity == nil })
    }

    @Test func youLeadsWithTheCaptainsThenTheViewerThenTheHubsGroups() {
        let captains = [CaptainTilePresentation(captain: piper, isWorking: false, isUnread: false, isResting: false)]

        let groups = ListRails.you(SettingsFixtures.data, captains: captains, selected: .settings(.drive(prefix: "")))

        #expect(groups.map { $0.map(\.target) } == [
            [.captain(piper.id)],
            [.settings(.profile)],
            [.settings(.automations), .settings(.drive(prefix: ""))],
            [.settings(.general), .settings(.notifications)],
            [.settings(.captains), .settings(.models), .settings(.projects), .settings(.computers), .settings(.people)],
            [.settings(.server), .settings(.appInfo)],
        ])
        #expect(groups.joined().filter(\.isSelected).map(\.target) == [.settings(.drive(prefix: ""))])
        #expect(groups[1][0].mark == .person(name: "Zach Knickerbocker", avatarURL: nil))
        #expect(groups[3][0].mark == .icon(.settings))
    }

    @Test func youLeavesAutomationsOutForSomeoneWhoCannotManageTheServer() {
        let member = SettingsData(
            server: SettingsServer(id: "srv", name: "Haus", slug: "haus", role: "Member", memberCount: 1, agentCount: 0),
            viewer: SettingsFixtures.viewer,
            agents: []
        )

        let targets = ListRails.you(member, captains: [], selected: nil).joined().map(\.target)

        #expect(!targets.contains(.settings(.automations)))
    }

    private func projectRow(
        _ chatID: String,
        isAll: Bool = false,
        isUnread: Bool = false,
        projectID: String? = nil
    ) -> ProjectRowPresentation {
        ProjectRowPresentation(
            chatID: chatID,
            name: chatID,
            appearance: .default,
            isAll: isAll,
            captains: [],
            openTaskCount: nil,
            lastActivityAt: now,
            isUnread: isUnread,
            projectID: projectID
        )
    }

    private func task(
        _ id: String,
        activity: TaskActivity = .idle,
        archivedAt: Date? = nil,
        captainID: String,
        projectID: String
    ) -> TaskRecord {
        TaskRecord(
            id: id,
            shortID: "k3mq7xta",
            title: id,
            activity: activity,
            archivedAt: archivedAt,
            captainID: captainID,
            computerID: "cmp_1",
            model: "gpt-5",
            projectID: projectID,
            serverID: "srv",
            version: 1,
            createdAt: now,
            updatedAt: now,
            createdBy: .user(userID: "user_me")
        )
    }
}
