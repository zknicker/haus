import Foundation
import HausModels

/// Whether a place shows its Work pill, and the count it wears: its open pull
/// requests. The pill shows while that count is above zero.
public struct WorkPillState: Hashable, Sendable {
    public let count: Int
    public let isVisible: Bool

    public init(count: Int, isVisible: Bool) {
        self.count = count
        self.isVisible = isVisible
    }

    public init(content: WorkViewContent) {
        self.init(count: content.pullRequests.count)
    }

    /// Counts from the Tasks' own list rows, which are held before a chat
    /// opens, so the pill is there from its first frame.
    public init(tasks: [TaskRecord]) {
        let open = tasks.flatMap { $0.pullStatuses ?? [] }.filter { ["open", "draft"].contains($0.state) }
        self.init(count: Set(open.map { "\($0.repository)#\($0.number)" }).count)
    }

    private init(count: Int) {
        self.init(count: count, isVisible: count > 0)
    }
}
