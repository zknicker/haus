import HausModels

/// What each tab's rail lists, in groups the rail separates with a hairline.
/// Every rail leads with the Captains, so they keep one place whichever tab
/// or Task is open; the groups after them follow the tab. Nothing archived
/// reaches a rail.
public enum ListRails {
    /// Home and Projects: the Captains, then the Projects the list shows.
    /// Projects' rail follows its list's filter, `#all` last; Home's passes
    /// no filter and keeps its list's order, `#all` first.
    public static func conversations(
        captains: [CaptainTilePresentation],
        projects: [ProjectRowPresentation],
        filter: ProjectsFilter? = ProjectsFilter(),
        selected: ListRailTarget?
    ) -> [[ListRailItem]] {
        [
            captainItems(captains, selected: selected),
            projectItems(filter?.apply(projects) ?? projects, selected: selected),
        ]
    }

    /// Tasks: the same Captains and Projects, with a dot on each that owns an
    /// open Task in the list's view.
    public static func tasks(
        captains: [CaptainTilePresentation],
        projects: [ProjectRowPresentation],
        content: TaskListContent,
        view: TaskListView,
        selected: ListRailTarget?
    ) -> [[ListRailItem]] {
        let sections = TaskListSections.sections(content.tasks ?? [], view: view, viewerUserID: content.viewerUserID)
        let open = sections.filter { $0.disc != .archived }.flatMap { section in
            section.tasks.map { (task: $0, isWorking: section.disc.isWorking) }
        }
        let captainActivity = activity(open) { $0.captainID }
        let projectActivity = activity(open) { $0.projectID }
        return [
            captainItems(captains, selected: selected) { captainActivity[$0.id] },
            projectItems(ProjectsFilter().apply(projects), selected: selected) {
                $0.projectID.flatMap { projectActivity[$0] }
            },
        ]
    }

    /// You: the Captains, the viewer, then the settings rows that select a
    /// screen in the hub's groups. Appearance and the app icon change in
    /// place, so they stay in the list.
    public static func you(
        _ data: SettingsData,
        captains: [CaptainTilePresentation],
        selected: ListRailTarget?
    ) -> [[ListRailItem]] {
        let profile = ListRailItem(
            target: .settings(.profile),
            label: data.viewer.displayName,
            mark: .person(name: data.viewer.displayName, avatarURL: data.viewer.avatarURL),
            isSelected: selected == .settings(.profile)
        )
        let groups = settingsGroups(canManageServer: data.canManageServer).map { group in
            group.map { route, label, icon in
                ListRailItem(target: .settings(route), label: label, mark: .icon(icon), isSelected: selected == .settings(route))
            }
        }
        return [captainItems(captains, selected: selected), [profile]] + groups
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

    private static func projectItems(
        _ rows: [ProjectRowPresentation],
        selected: ListRailTarget?,
        activity: (ProjectRowPresentation) -> ListRailActivity? = { _ in nil }
    ) -> [ListRailItem] {
        rows.map { row in
            ListRailItem(
                target: .chat(row.chatID),
                label: row.name,
                mark: .project(row.appearance),
                isUnread: row.isUnread,
                activity: activity(row),
                isSelected: selected == .chat(row.chatID)
            )
        }
    }

    private static func activity(
        _ open: [(task: TaskRecord, isWorking: Bool)],
        owner: (TaskRecord) -> String?
    ) -> [String: ListRailActivity] {
        open.reduce(into: [:]) { result, entry in
            guard let id = owner(entry.task) else { return }
            if entry.isWorking { result[id] = .working } else if result[id] == nil { result[id] = .open }
        }
    }

    private static func settingsGroups(canManageServer: Bool) -> [[(SettingsRoute, String, HausIconName)]] {
        let automations: [(SettingsRoute, String, HausIconName)] = canManageServer
            ? [(.automations, "Automations", .reminder)]
            : []
        return [
            automations + [(.drive(prefix: ""), "Drive", .folder)],
            [(.general, "General", .settings), (.notifications, "Notifications", .notification)],
            [
                (.captains, "Captains", .agents),
                (.models, "Models & connections", .skill),
                (.projects, "Projects", .channel),
                (.computers, "Devices", .computer),
                (.people, "People", .members),
            ],
            [(.server, "Server", .server), (.appInfo, "About", .info)],
        ]
    }
}

extension TaskDiscState {
    /// A Task working or waiting on you, which the rail shows in the accent.
    var isWorking: Bool {
        switch self {
        case .active(.working), .active(.needsYou): true
        default: false
        }
    }
}
