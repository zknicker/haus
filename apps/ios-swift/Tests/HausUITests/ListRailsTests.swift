import Foundation
import HausModels
import Testing
@testable import HausUI

struct ListRailsTests {
    private let now = Date(timeIntervalSince1970: 1_800_000_000)
    private let piper = CaptainIdentity(id: "agent_piper", name: "Piper", avatarURL: nil)
    private let juniper = CaptainIdentity(id: "agent_juniper", name: "Juniper", avatarURL: nil)
    private let zero = CaptainIdentity(id: "agent_zero", name: "Zero", avatarURL: nil)

    @Test func homeListsEveryCaptainThenTheProjectsWithUnreadDotsAndTheSelection() {
        let captains = [
            CaptainTilePresentation(captain: piper, isWorking: true, isUnread: true, isResting: false),
            CaptainTilePresentation(captain: juniper, isWorking: false, isUnread: false, isResting: false),
            CaptainTilePresentation(captain: zero, isWorking: false, isUnread: false, isResting: true),
        ]
        let projects = [projectRow("chat_all", isAll: true), projectRow("chat_finance", isUnread: true)]

        let groups = ListRails.home(captains: captains, projects: projects, selected: .chat("chat_finance"))

        #expect(groups.count == 2)
        #expect(groups[0].map(\.target) == [.captain(piper.id), .captain(juniper.id), .captain(zero.id)])
        #expect(groups[0].map(\.label) == ["Piper", "Juniper", "Zero"])
        #expect(groups[0][0].mark == .captain(piper, isWorking: true))
        #expect(groups[0].map(\.isUnread) == [true, false, false])
        #expect(groups[1].map(\.target) == [.chat("chat_finance"), .chat("chat_all")])
        #expect(groups[1].map(\.isUnread) == [true, false])
        #expect(groups.joined().filter(\.isSelected).map(\.target) == [.chat("chat_finance")])
    }

    @Test func homeMarksTheCaptainWhoseDMTheDetailShows() {
        let captains = [CaptainTilePresentation(captain: piper, isWorking: false, isUnread: false, isResting: false)]

        let shown = ListRails.home(captains: captains, projects: [], selected: .captain(piper.id))
        let elsewhere = ListRails.home(captains: captains, projects: [], selected: .task("task_1"))

        #expect(shown[0].map(\.isSelected) == [true])
        #expect(elsewhere.joined().allSatisfy { !$0.isSelected })
    }

    @Test func projectsListTheirIconsWithAllLastAndUnreadDots() {
        let rows = [
            projectRow("chat_all", isAll: true),
            projectRow("chat_ops", isUnread: true),
            projectRow("chat_security"),
        ]

        let items = ListRails.projects(rows, selectedChatID: "chat_security").joined()

        #expect(items.map(\.target) == ["chat_ops", "chat_security", "chat_all"])
        #expect(items.map(\.isUnread) == [true, false, false])
        #expect(items.map(\.isSelected) == [false, true, false])
        #expect(items.allSatisfy { if case .project = $0.mark { true } else { false } })
    }

    @Test func tasksListOnlyTheViewsActiveTasksInActivityOrder() {
        let content = TaskListContent(
            tasks: [
                task("idle", activity: .idle),
                task("working", activity: .working),
                task("needs", needsYou: true),
                task("done", archivedAt: now),
            ],
            viewerUserID: "user_me",
            unreadTaskIDs: ["idle"]
        )

        let items = ListRails.tasks(content, view: .all, selectedTaskID: "working").joined()

        #expect(items.map(\.target) == ["needs", "working", "idle"])
        #expect(items.map(\.mark) == [
            .task(.active(.needsYou), monogram: "NE"),
            .task(.active(.working), monogram: "WO"),
            .task(.active(.idle), monogram: "ID"),
        ])
        #expect(items.map(\.isUnread) == [false, false, true])
        #expect(items.map(\.isSelected) == [false, true, false])
    }

    @Test func tasksRailIsEmptyUntilTheListLoads() {
        let content = TaskListContent(tasks: nil, viewerUserID: "user_me")

        #expect(ListRails.tasks(content, view: .mine, selectedTaskID: nil).joined().isEmpty)
    }

    @Test func youListsTheViewerThenTheSettingsRowsThatSelectAScreen() {
        let groups = ListRails.you(SettingsFixtures.data, selected: .drive(prefix: ""))

        #expect(groups.map { $0.map(\.target) } == [
            [.profile],
            [.automations, .drive(prefix: ""), .general, .notifications, .captains, .models, .projects, .computers, .people, .server, .appInfo],
        ])
        #expect(groups.joined().filter(\.isSelected).map(\.target) == [.drive(prefix: "")])
        #expect(groups[0][0].mark == .person(name: "Zach Knickerbocker", avatarURL: nil))
        #expect(groups[1][2].mark == .icon(.settings))
    }

    @Test func youLeavesAutomationsOutForSomeoneWhoCannotManageTheServer() {
        let member = SettingsData(
            server: SettingsServer(id: "srv", name: "Haus", slug: "haus", role: "Member", memberCount: 1, agentCount: 0),
            viewer: SettingsFixtures.viewer,
            agents: []
        )

        #expect(!ListRails.you(member, selected: nil).joined().map(\.target).contains(.automations))
    }

    private func projectRow(_ chatID: String, isAll: Bool = false, isUnread: Bool = false) -> ProjectRowPresentation {
        ProjectRowPresentation(
            chatID: chatID,
            name: chatID,
            appearance: .default,
            isAll: isAll,
            captains: [],
            openTaskCount: nil,
            lastActivityAt: now,
            isUnread: isUnread,
            projectID: nil
        )
    }

    private func task(_ id: String, activity: TaskActivity = .idle, needsYou: Bool = false, archivedAt: Date? = nil) -> TaskRecord {
        TaskRecord(
            id: id,
            shortID: "k3mq7xta",
            title: id,
            activity: activity,
            needsYou: needsYou,
            archivedAt: archivedAt,
            computerID: "cmp_1",
            model: "gpt-5",
            projectID: "chat_product",
            serverID: "srv",
            version: 1,
            createdAt: now,
            updatedAt: now,
            createdBy: .user(userID: "user_me")
        )
    }
}
