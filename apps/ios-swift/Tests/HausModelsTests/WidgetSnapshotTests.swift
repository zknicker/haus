import Foundation
import Testing
@testable import HausModels

@Suite("Widget snapshot")
struct WidgetSnapshotTests {
    private let start = Date(timeIntervalSince1970: 1_800_000_000)

    @Test("My Tasks keeps the followed active Tasks, needing you first, newest first within a status")
    func followedActiveInListOrder() {
        let tasks = [
            task("idle_old", activity: .idle, minutes: 1),
            task("working_new", activity: .working, minutes: 9),
            task("unfollowed", activity: .working, followed: false, minutes: 10),
            task("archived", activity: .idle, archived: true, minutes: 11),
            task("needs_old", activity: .working, needsYou: true, minutes: 2),
            task("failed", activity: .failed, minutes: 8),
            task("waiting", activity: .waiting, minutes: 7),
            task("needs_new", activity: .idle, needsYou: true, minutes: 6),
            task("working_old", activity: .working, minutes: 3),
        ]

        let snapshot = WidgetSnapshot.myTasks(tasks, serverID: "srv_a", lead: captain)

        #expect(snapshot.rows.map(\.id) == [
            "needs_new", "needs_old", "working_new", "working_old", "waiting", "failed", "idle_old",
        ])
        #expect(snapshot.activeCount == 7)
        #expect(snapshot.workingCount == 2)
        #expect(snapshot.serverID == "srv_a")
        #expect(!snapshot.isQuiet)
    }

    @Test("Rows stop at the large size's nine, and the count still covers every Task")
    func rowCap() {
        let tasks = (0..<14).map { task("t\($0)", activity: .working, minutes: $0) }

        let snapshot = WidgetSnapshot.myTasks(tasks, serverID: "srv_a", lead: captain)

        #expect(snapshot.rows.count == WidgetSnapshot.rowLimit)
        #expect(snapshot.activeCount == 14)
        #expect(snapshot.hiddenCount(showing: 3) == 11)
        #expect(snapshot.hiddenCount(showing: 20) == 5)
        #expect(snapshot.isQuiet)
    }

    @Test("An edit the widget does not draw leaves the snapshot equal")
    func undrawnEditsCompareEqual() {
        let before = task("a", activity: .working, minutes: 1)
        let after = task("a", activity: .working, minutes: 1, version: 7, updatedMinutes: 40)

        #expect(
            WidgetSnapshot.myTasks([before], serverID: "srv_a", lead: captain)
                == WidgetSnapshot.myTasks([after], serverID: "srv_a", lead: captain)
        )
    }

    @Test("A snapshot survives the trip through JSON unchanged")
    func codableRoundTrip() throws {
        let snapshot = WidgetSnapshot.myTasks(
            [task("a", activity: .working, needsYou: true, minutes: 1), task("b", activity: .failed, minutes: 2)],
            serverID: "srv_a",
            lead: captain
        )

        let data = try HausJSON.encoder().encode(snapshot)

        #expect(try HausJSON.decoder().decode(WidgetSnapshot.self, from: data) == snapshot)
    }

    @Test("An avatar URL names one stable file")
    func avatarFileNames() throws {
        let first = try #require(URL(string: "https://haus.test/avatars/blippy-1.png"))
        let second = try #require(URL(string: "https://haus.test/avatars/blippy-2.png"))

        #expect(WidgetTaskLead.avatarFileName(for: first) == WidgetTaskLead.avatarFileName(for: first))
        #expect(WidgetTaskLead.avatarFileName(for: first) != WidgetTaskLead.avatarFileName(for: second))
        #expect(WidgetTaskLead.avatarFileName(for: first).hasSuffix(".png"))
    }

    @Test("Widget links round-trip through their URL and reject anything else")
    func links() throws {
        let task = HausLink.task(serverID: "srv_a", taskID: "task_1")
        let tasks = HausLink.tasks(serverID: "srv_a")

        #expect(task.url.absoluteString == "haus://servers/srv_a/tasks/task_1")
        #expect(HausLink(url: task.url) == task)
        #expect(HausLink(url: tasks.url) == tasks)
        #expect(HausLink(url: try #require(URL(string: "haus://sso-callback?code=1"))) == nil)
        #expect(HausLink(url: try #require(URL(string: "haus://servers/srv_a/chats/c"))) == nil)
        #expect(HausLink(url: try #require(URL(string: "https://servers/srv_a/tasks"))) == nil)
    }

    private func captain(_ task: TaskRecord) -> WidgetTaskLead {
        WidgetTaskLead(kind: .captain, id: "agent_blippy", name: "Blippy", avatarFile: "blippy.png")
    }

    private func task(
        _ id: String,
        activity: TaskActivity,
        needsYou: Bool = false,
        followed: Bool = true,
        archived: Bool = false,
        minutes: Int,
        version: Int = 1,
        updatedMinutes: Int? = nil
    ) -> TaskRecord {
        let createdAt = start.addingTimeInterval(TimeInterval(minutes * 60))
        return TaskRecord(
            id: id,
            shortID: id,
            title: "Task \(id)",
            activity: activity,
            needsYou: needsYou,
            followed: followed,
            archivedAt: archived ? createdAt : nil,
            captainID: "agent_blippy",
            projectID: "project_a",
            serverID: "srv_a",
            version: version,
            createdAt: createdAt,
            updatedAt: start.addingTimeInterval(TimeInterval((updatedMinutes ?? minutes) * 60)),
            createdBy: .agent(agentID: "agent_blippy")
        )
    }
}
