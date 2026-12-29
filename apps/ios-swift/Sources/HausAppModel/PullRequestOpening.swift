import HausModels
import Observation

/// A tap on a Task's pull request, on its way to the pull request's page, which needs the reading
/// `task.get` carries. A tap that comes before the answer waits for it, and opens nothing once the
/// person has gone elsewhere.
@MainActor
@Observable
public final class PullRequestOpening {
    /// Whether the last tap ended without a page.
    public private(set) var hasFailed = false

    public init() {}

    public func clearFailure() {
        hasFailed = false
    }

    public func open(_ pull: PullRequestKey, taskID: String, tasks: TasksModel, router: HausRouter) async {
        if let held = tasks.heldPullRequest(pull, taskID: taskID) {
            router.open(.pullRequest(held))
            return
        }
        let visit = router.visit
        let reading = try? await tasks.pullRequest(pull, taskID: taskID)
        // Opening the page is a move too, so of two quick taps only the first opens it.
        guard router.visit == visit else { return }
        if let reading {
            router.open(.pullRequest(reading))
        } else {
            hasFailed = true
        }
    }
}
