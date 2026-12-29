import HausModels

/// The pull request a Task's header names, the same one its list row marks.
public struct TaskHeaderPull: Hashable, Sendable {
    /// `PR #524 · Approved`
    public let line: String
    public let mark: PullRequestMark
    /// What tapping the line opens; nil until `task.get` has answered.
    public let reading: PullRequestReading?

    /// `statuses` are the Task's list row's, which name deployments and are held before the Task
    /// opens. Only a Task on no held list goes by its own readings.
    public init?(statuses: [TaskPullStatus]?, readings: [PullRequestReading]) {
        if let statuses {
            guard let pull = statuses.leading else { return nil }
            line = pull.line
            mark = pull.mark
            reading = readings.first { $0.number == pull.number && $0.repository == pull.repository }
        } else {
            guard let pull = readings.leading else { return nil }
            line = pull.line
            mark = pull.mark
            reading = pull
        }
    }
}
