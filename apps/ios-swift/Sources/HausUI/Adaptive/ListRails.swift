import HausModels

/// What each tab's rail lists, in groups the rail separates with a hairline.
/// Every rail leads with the Captains, so they keep one place whichever tab
/// or Task is open; the groups after them follow the tab. Nothing archived
/// reaches a rail.
public enum ListRails {
    /// Home: the Captains, then the channels its list shows, in its order.
    public static func conversations(
        captains: [CaptainTilePresentation],
        channels: [HomeRowPresentation],
        selected: ListRailTarget?
    ) -> [[ListRailItem]] {
        [captainItems(captains, selected: selected), channelItems(channels, selected: selected)]
    }

    /// Tasks: the same Captains, with a dot on each that owns an open Task in
    /// the list's view.
    public static func tasks(
        captains: [CaptainTilePresentation],
        content: TaskListContent,
        view: TaskListView,
        selected: ListRailTarget?
    ) -> [[ListRailItem]] {
        let sections = TaskListSections.sections(content.tasks ?? [], view: view)
        let open = sections.filter { $0.disc != .archived }.flatMap { section in
            section.tasks.map { (task: $0, isWorking: section.disc.isWorking) }
        }
        let activity = captainActivity(open)
        return [captainItems(captains, selected: selected) { activity[$0.id] }]
    }

    private static func captainItems(
        _ captains: [CaptainTilePresentation],
        selected: ListRailTarget?,
        activity: (CaptainTilePresentation) -> ListRailActivity? = { _ in nil }
    ) -> [ListRailItem] {
        captains.map { tile in
            ListRailItem(
                target: .captain(tile.id),
                label: tile.captain.name,
                mark: .captain(tile.captain, isWorking: tile.isWorking),
                isUnread: tile.isUnread,
                activity: activity(tile),
                isSelected: selected == .captain(tile.id)
            )
        }
    }

    private static func channelItems(_ rows: [HomeRowPresentation], selected: ListRailTarget?) -> [ListRailItem] {
        rows.map { row in
            ListRailItem(
                target: .chat(row.id),
                label: "#\(row.title)",
                mark: .icon(.channel),
                isUnread: row.isUnread,
                isSelected: selected == .chat(row.id)
            )
        }
    }

    private static func captainActivity(_ open: [(task: TaskRecord, isWorking: Bool)]) -> [String: ListRailActivity] {
        open.reduce(into: [:]) { result, entry in
            guard let id = entry.task.captainID else { return }
            if entry.isWorking { result[id] = .working } else if result[id] == nil { result[id] = .open }
        }
    }
}

extension TaskDiscState {
    /// A working Task, which the rail shows in the accent.
    var isWorking: Bool {
        switch self {
        case .active(.working): true
        default: false
        }
    }
}
