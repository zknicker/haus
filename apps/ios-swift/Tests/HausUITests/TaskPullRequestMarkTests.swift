import Foundation
import HausModels
@testable import HausUI
import Testing

/// Which mark a Task's row shows and which line its header shows, ported from desktop's `taskMark`.
struct TaskPullRequestMarkTests {
    // MARK: - Row

    @Test func aQuietTaskIsMarkedByItsPullRequest() {
        #expect(rowMark([pull(1)]) == .open)
        #expect(rowMark([pull(1, state: "draft")]) == .draft)
        #expect(rowMark([pull(1, checks: "failing")]) == .attention)
        #expect(rowMark([pull(1, state: "draft", review: "changes-requested")]) == .attention)
        #expect(rowMark([pull(1, state: "merged", deploymentFailed: true)]) == .attention)
        #expect(rowMark([pull(1, state: "draft"), pull(2)]) == .open)
        #expect(rowMark([pull(1), pull(2, checks: "failing")]) == .attention)
    }

    @Test func aTaskWithNoLivePullRequestKeepsItsDisc() {
        #expect(TaskRowMark(task()) == .disc(.active(.idle)))
        #expect(TaskRowMark(task(pulls: [pull(1, state: "merged"), pull(2, state: "closed")])) == .disc(.active(.idle)))
        #expect(TaskRowMark(task(archivedAt: .now, pulls: [pull(1)])) == .disc(.archived))
    }

    @Test(arguments: [TaskActivity.working, .waiting, .failed])
    func aTaskThatIsNotQuietKeepsItsDisc(activity: TaskActivity) {
        let task = task(activity, pulls: [pull(1, checks: "failing")])
        #expect(TaskRowMark(task) == .disc(TaskDiscState(task)))
    }

    @Test func aRowSpeaksItsPullRequest() {
        #expect(TaskRowMark(task(pulls: [pull(524, review: "approved")])).label == "PR #524 · Approved")
        #expect(TaskRowMark(task()).label == "Idle")
    }

    // MARK: - Header

    @Test func aQuietTasksHeaderNamesThePullRequestItsRowMarks() throws {
        let statuses = [pull(1, review: "approved"), pull(2, checks: "failing")]
        let header = header(statuses: statuses, readings: [reading(1), reading(2)])
        let shown = try #require(header.pull)

        #expect(header.line(outage: nil) == .pull(shown))
        #expect(shown.line == TaskRowMark(task(pulls: statuses)).label)
        #expect(shown.mark == rowMark(statuses))
        #expect(shown.key == reading(2).key)
    }

    @Test func theLineNamesItsPullRequestBeforeTheReadingArrives() throws {
        let shown = try #require(header(statuses: [pull(1)], readings: []).pull)
        #expect(shown.line == "PR #1 · Awaiting review")
        #expect(shown.key == PullRequestKey(repository: "haus/haus", number: 1))
    }

    @Test func aTaskOnNoHeldListGoesByItsOwnReadings() {
        #expect(header(statuses: nil, readings: [reading(1, state: "merged"), reading(2)]).pull?.key == reading(2).key)
        #expect(header(statuses: [], readings: [reading(2)]).pull == nil)
    }

    @Test(arguments: [(TaskActivity.working, "Working"), (.waiting, "Waiting"), (.failed, "Failed")])
    func aTaskThatIsNotQuietKeepsItsStatusLine(activity: TaskActivity, label: String) {
        let header = header(activity, statuses: [pull(1)], readings: [reading(1)])
        #expect(header.line(outage: nil) == .text("\(label) · Opus"))
    }

    @Test func theConnectionNoticeWins() {
        #expect(header(statuses: [pull(1)], readings: [reading(1)]).line(outage: "Offline") == .text("Offline"))
        #expect(header(statuses: [], readings: []).line(outage: nil) == .text("Idle · Opus"))
    }

    private func rowMark(_ pulls: [TaskPullStatus]) -> PullRequestMark? {
        guard case .pull(let pull) = TaskRowMark(task(pulls: pulls)) else { return nil }
        return pull.mark
    }

    private func header(
        _ activity: TaskActivity = .idle, statuses: [TaskPullStatus]?, readings: [PullRequestReading]
    ) -> TaskChatHeaderPresentation {
        TaskChatHeaderPresentation(
            task(activity), model: "Opus", pull: TaskHeaderPull(statuses: statuses, readings: readings)
        )
    }

    private func pull(
        _ number: Int, state: String = "open", checks: String = "none", review: String = "none",
        deploymentFailed: Bool = false
    ) -> TaskPullStatus {
        TaskPullStatus(
            number: number, repository: "haus/haus", state: state, checks: checks, review: review,
            deploymentFailed: deploymentFailed
        )
    }

    private func reading(_ number: Int, state: String = "open") -> PullRequestReading {
        PullRequestReading(
            number: number, repository: "haus/haus", state: state, url: "https://github.com/haus/haus/pull/\(number)"
        )
    }

    private func task(
        _ activity: TaskActivity = .idle, archivedAt: Date? = nil, pulls: [TaskPullStatus]? = nil
    ) -> TaskRecord {
        TaskRecord(
            id: "t", shortID: "k3mq7xta", title: "Crop avatars", activity: activity, archivedAt: archivedAt,
            projectID: "p", serverID: "s", version: 1, createdAt: .distantPast, updatedAt: .distantPast,
            createdBy: .user(userID: "u"), pullStatuses: pulls
        )
    }
}
