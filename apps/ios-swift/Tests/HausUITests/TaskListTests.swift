import Foundation
import HausModels
import Testing
@testable import HausUI

struct TaskListTests {
    private let now = Date(timeIntervalSince1970: 1_800_000_000)

    @Test func activeListsGroupByActivityWorkingFirst() {
        let tasks = [
            task("idle", activity: .idle),
            task("working", activity: .working),
            task("failed", activity: .failed),
            task("waiting", activity: .waiting),
        ]

        let sections = TaskListSections.sections(tasks, view: .all)

        #expect(sections.map(\.title) == ["Working", "Waiting", "Idle", "Failed"])
        #expect(sections.map { $0.tasks.map(\.id) } == [["working"], ["waiting"], ["idle"], ["failed"]])
    }

    @Test func rowsRunNewestFirstLikeTheWebTasksPage() {
        let tasks = [task("old", hoursAgo: 5), task("new", hoursAgo: 1), task("mid", hoursAgo: 3)]

        let sections = TaskListSections.sections(tasks, view: .all)

        #expect(sections.first?.tasks.map(\.id) == ["new", "mid", "old"])
    }

    @Test func myTasksAreTheOnesTheReaderFollows() {
        let tasks = [
            task("followed", followed: true),
            task("theirs", createdBy: .user(userID: "user_other")),
            task("crew", createdBy: .agent(agentID: "agent_1")),
        ]

        #expect(TaskListSections.sections(tasks, view: .mine).flatMap(\.tasks).map(\.id) == ["followed"])
        #expect(TaskListSections.sections(tasks, view: .all).flatMap(\.tasks).count == 3)
    }

    @Test func archivedTasksListFlatByWhenEachWasArchived() {
        let tasks = [
            task("first", archivedHoursAgo: 10, activity: .failed),
            task("last", archivedHoursAgo: 1, activity: .working),
        ]

        let sections = TaskListSections.sections(tasks, view: .archived)

        #expect(sections.map(\.title) == ["Archived"])
        #expect(sections.first?.tasks.map(\.id) == ["last", "first"])
    }

    @Test func anEmptyListHasNoSectionsAndSaysWhereTasksComeFrom() {
        #expect(TaskListSections.sections([], view: .mine).isEmpty)
        #expect(TaskListSections.emptyTitle(.mine) == "No tasks yet")
        #expect(TaskListSections.emptyMessage(.all) == "Start one from Home, or ask a Captain to.")
        #expect(TaskListSections.emptyTitle(.archived) == "No archived tasks")
        #expect(TaskListSections.emptyMessage(.archived) == nil)
    }

    @Test func theViewsAreTheWebTasksPageTabs() {
        #expect(TaskListView.allCases.map(\.title) == ["My tasks", "All tasks", "Archived"])
        #expect(TaskListView.archived.isArchived)
        #expect(!TaskListView.mine.isArchived)
    }

    @Test func aCaptainFilterKeepsOnlyTheTasksThatCaptainOwns() {
        let tasks = [task("forge", captainID: "agt_forge"), task("zero", captainID: "agt_zero"), task("none")]

        #expect(TaskListSections.sections(tasks, view: .all, captainID: "agt_forge").flatMap(\.tasks).map(\.id) == ["forge"])
        #expect(TaskListSections.sections(tasks, view: .all).flatMap(\.tasks).count == 3)
        #expect(TaskListSections.sections(tasks, view: .all, captainID: "agt_gone").isEmpty)
    }

    @Test func aDiscSaysArchivedOrTheActivity() {
        #expect(TaskDiscState(task("a", archivedHoursAgo: 1)).label == "Archived")
        #expect(TaskDiscState(task("w", activity: .working)).label == "Working")
        #expect(TaskDiscState(task("n", activity: .waiting)).label == "Waiting")
        #expect(TaskDiscState(isArchived: false, status: nil).label == "Active")
    }

    private func task(
        _ id: String,
        hoursAgo: Double = 1,
        archivedHoursAgo: Double? = nil,
        activity: TaskActivity = .idle,
        followed: Bool = false,
        createdBy: TaskActor = .user(userID: "user_me"),
        captainID: String? = nil
    ) -> TaskRecord {
        let createdAt = now.addingTimeInterval(-hoursAgo * 3_600)
        return TaskRecord(
            id: id,
            shortID: "k3mq7xta",
            title: id,
            activity: activity,
            followed: followed,
            archivedAt: archivedHoursAgo.map { now.addingTimeInterval(-$0 * 3_600) },
            captainID: captainID,
            computerID: "cmp_1",
            model: "gpt-5",
            projectID: "chat_product",
            serverID: "srv",
            version: 1,
            createdAt: createdAt,
            updatedAt: createdAt,
            createdBy: createdBy
        )
    }
}
