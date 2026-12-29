import HausModels

/// The pull request a Task's header names, the same one its list row marks.
public struct TaskHeaderPull: Hashable, Sendable {
    /// `PR #524 · Approved`
    public let line: String
    public let mark: PullRequestMark
    /// What tapping the line opens.
    public let key: PullRequestKey

    /// `statuses` are the Task's list row's, which name deployments and are held before the Task
    /// opens. Only a Task on no held list goes by its own readings.
    public init?(statuses: [TaskPullStatus]?, readings: [PullRequestReading]) {
        let leading: (any PullRequestStatus)? = if let statuses { statuses.leading } else { readings.leading }
        guard let leading else { return nil }
        line = leading.line
        mark = leading.mark
        key = leading.key
    }
}
