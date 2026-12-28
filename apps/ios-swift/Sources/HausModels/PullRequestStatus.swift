import Foundation

/// What a pull request's state, checks and review add up to, in the web App's
/// words (`tasks/task-progress.ts`).
public protocol PullRequestStatus {
    var state: String { get }
    var checks: String { get }
    var review: String { get }
    var deploymentFailed: Bool { get }
}

extension PullRequestStatus {
    public var isLive: Bool {
        deploymentFailed || state == "open" || state == "draft"
    }

    public var needsAttention: Bool {
        deploymentFailed || checks == "failing" || review == "changes-requested"
    }

    public var statusLabel: String {
        if deploymentFailed { return "Deployment failed" }
        if checks == "failing" { return "Checks failed" }
        if review == "changes-requested" { return "Changes requested" }
        if state == "draft" { return "Draft" }
        if checks == "pending" { return "Checks running" }
        if review == "approved" { return "Approved" }
        return review == "none" ? "Awaiting review" : "Open"
    }
}

/// `task.get` says nothing about deployments; only a list's statuses do.
extension PullRequestReading: PullRequestStatus {
    public var deploymentFailed: Bool { false }
}

/// One of a listed Task's pull requests (`taskListSchema`'s `pullStatuses`).
public struct TaskPullStatus: Decodable, Hashable, Sendable, PullRequestStatus {
    public let number: Int
    public let repository: String
    public let state: String
    public let checks: String
    public let review: String
    public let deploymentFailed: Bool

    public init(
        number: Int,
        repository: String,
        state: String,
        checks: String = "none",
        review: String = "none",
        deploymentFailed: Bool = false
    ) {
        self.number = number
        self.repository = repository
        self.state = state
        self.checks = checks
        self.review = review
        self.deploymentFailed = deploymentFailed
    }

    enum CodingKeys: String, CodingKey {
        case number, repository, state, checks, review, deploymentFailed
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        number = try container.decode(Int.self, forKey: .number)
        repository = try container.decode(String.self, forKey: .repository)
        state = try container.decode(String.self, forKey: .state)
        checks = try container.decode(String.self, forKey: .checks)
        review = try container.decode(String.self, forKey: .review)
        deploymentFailed = try container.decodeIfPresent(Bool.self, forKey: .deploymentFailed) ?? false
    }
}

extension TaskRecord {
    /// The pull request a list row speaks for: the one most in need of a
    /// person, then the one waiting on review or checks.
    public var leadingPull: TaskPullStatus? {
        let pulls = (pullStatuses ?? []).filter(\.isLive)
        return pulls.first(where: \.deploymentFailed)
            ?? pulls.first(where: \.needsAttention)
            ?? pulls.first { $0.state == "open" && ($0.review == "none" || $0.checks == "pending") }
            ?? pulls.first { $0.state == "open" }
            ?? pulls.first
    }

    /// What a list row says after who created the Task; nil when there is
    /// nothing to say, and always for an archived Task.
    public var progressDetail: String? {
        guard !isArchived else { return nil }
        let pieces = [
            activity == .failed ? "Run failed" : nil,
            activity == .waiting ? "Computer offline" : nil,
            leadingPull.map { "PR #\($0.number) · \($0.statusLabel)" },
        ]
        .compactMap(\.self)
        return pieces.isEmpty ? nil : pieces.joined(separator: " · ")
    }
}
