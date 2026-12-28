import Foundation
import Testing
@testable import HausModels

/// A Task row's detail and pull request words, ported from desktop's
/// `task-progress.test.ts`.
struct PullRequestStatusTests {
    @Test func theLabelNamesTheMostPressingFact() {
        #expect(pull(checks: "failing", deploymentFailed: true).statusLabel == "Deployment failed")
        #expect(pull(state: "draft", checks: "failing").statusLabel == "Checks failed")
        #expect(pull(checks: "pending", review: "changes-requested").statusLabel == "Changes requested")
        #expect(pull(state: "draft", checks: "pending").statusLabel == "Draft")
        #expect(pull(checks: "pending", review: "approved").statusLabel == "Checks running")
        #expect(pull(checks: "passing", review: "approved").statusLabel == "Approved")
        #expect(pull(checks: "passing").statusLabel == "Awaiting review")
        #expect(pull(review: "unknown").statusLabel == "Open")
    }

    @Test func aRowSpeaksForThePullRequestThatNeedsAPersonMost() {
        let merged = pull(1, state: "merged")
        let approved = pull(2, review: "approved")
        let waiting = pull(3)
        let failing = pull(4, checks: "failing")
        let undeployed = pull(5, state: "merged", deploymentFailed: true)

        #expect(task(pulls: [merged, approved, waiting, failing, undeployed]).leadingPull == undeployed)
        #expect(task(pulls: [merged, approved, waiting, failing]).leadingPull == failing)
        #expect(task(pulls: [merged, approved, waiting]).leadingPull == waiting)
        #expect(task(pulls: [merged, approved]).leadingPull == approved)
        #expect(task(pulls: [merged]).leadingPull == nil)
    }

    @Test func theDetailSaysWhatStoppedTheTaskThenItsPullRequest() {
        #expect(task(.failed, pulls: [pull(4, checks: "failing")]).progressDetail == "Run failed · PR #4 · Checks failed")
        #expect(task(.waiting).progressDetail == "Computer offline")
        #expect(task(.idle, pulls: [pull(3)]).progressDetail == "PR #3 · Awaiting review")
        #expect(task(.idle).progressDetail == nil)
        #expect(task(.failed, archivedAt: .now, pulls: [pull(4)]).progressDetail == nil)
    }

    @Test func aListRowKeepsItsPullRequestsUnderAnAnswerWithoutThem() {
        let held = task(pulls: [pull(3)])
        #expect(task().keepingPullStatuses(of: held).pullStatuses == held.pullStatuses)
        #expect(task(pulls: []).keepingPullStatuses(of: held).pullStatuses == [])
        #expect(held.replacing(followed: true).pullStatuses == held.pullStatuses)
    }

    @Test func aDetachedCheckoutDecodesWithNoBranch() throws {
        let json = #"{"checkouts":[{"branch":"haus/one","repo":"acme/app"},{"branch":null,"repo":"acme/docs"}]}"#
        let answer = try HausJSON.decoder().decode(TaskCheckouts.self, from: Data(json.utf8))
        #expect(answer.checkouts == [
            TaskCheckout(branch: "haus/one", repo: "acme/app"),
            TaskCheckout(branch: nil, repo: "acme/docs"),
        ])
    }

    @Test func aCheckoutRetrySaysWhetherToSkipTheRepo() throws {
        let input = TaskRetryCheckoutInput(serverID: "srv", taskID: "task", withoutRepo: true)
        let sent = try JSONSerialization.jsonObject(with: JSONEncoder().encode(input)) as? [String: AnyHashable]
        #expect(sent == ["serverId": "srv", "taskId": "task", "withoutRepo": true])
    }

    private func pull(
        _ number: Int = 1,
        state: String = "open",
        checks: String = "none",
        review: String = "none",
        deploymentFailed: Bool = false
    ) -> TaskPullStatus {
        TaskPullStatus(
            number: number, repository: "acme/app", state: state, checks: checks, review: review,
            deploymentFailed: deploymentFailed
        )
    }

    private func task(
        _ activity: TaskActivity = .idle,
        archivedAt: Date? = nil,
        pulls: [TaskPullStatus]? = nil
    ) -> TaskRecord {
        TaskRecord(
            id: "task", shortID: "k3mq7xta", title: "Task", activity: activity, archivedAt: archivedAt,
            projectID: "project", serverID: "srv", version: 1, createdAt: .distantPast, updatedAt: .distantPast,
            createdBy: .user(userID: "user"), pullStatuses: pulls
        )
    }
}
