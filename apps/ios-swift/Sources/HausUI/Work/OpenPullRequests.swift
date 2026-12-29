import HausModels

extension [TaskRecord] {
    /// The open pull requests on these Tasks' list rows, each once however many Tasks share it.
    public var openPullRequestCount: Int {
        let open = flatMap { $0.pullStatuses ?? [] }.filter { ["open", "draft"].contains($0.state) }
        return Set(open.map { "\($0.repository)#\($0.number)" }).count
    }
}

extension ChatScreenView {
    /// A Captain's open pull requests, as a row of the header's menu. A channel's Files opens the
    /// same page, and a Task's menu lists each of its own.
    var pullRequestMenuActions: [ChatHeaderMenuAction] {
        guard !chat.kind.isChannel, openPullRequestCount > 0 else { return [] }
        return [
            ChatHeaderMenuAction(
                id: "pullRequests",
                title: WorkFilter.pullRequests.title,
                subtitle: openPullRequestCount.formatted(),
                systemImage: "arrow.triangle.pull",
                perform: onOpenWork
            ),
        ]
    }
}
