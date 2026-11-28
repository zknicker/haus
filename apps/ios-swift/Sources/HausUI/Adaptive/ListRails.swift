import HausModels

/// What each tab's rail lists, in groups the rail separates with a hairline,
/// from what its full list already draws. Nothing archived reaches a rail.
public enum ListRails {
    /// Home: every Captain in the grid's order, then the Projects.
    public static func home(
        captains: [CaptainTilePresentation],
        projects: [ProjectRowPresentation],
        selected: HomeRowTarget?
    ) -> [[ListRailItem<HomeRowTarget>]] {
        let captainItems = captains.map { tile in
            ListRailItem(
                target: HomeRowTarget.captain(tile.id),
                label: tile.captain.name,
                mark: .captain(tile.captain, isWorking: tile.isWorking),
                isUnread: tile.isUnread,
                isSelected: selected == .captain(tile.id)
            )
        }
        return [captainItems, projectItems(projects, selected: selected) { .chat($0) }]
    }

    /// The Projects, in the list's order with `#all` last.
    public static func projects(_ rows: [ProjectRowPresentation], selectedChatID: String?) -> [[ListRailItem<String>]] {
        [projectItems(rows, selected: selectedChatID) { $0 }]
    }

    /// The active Tasks of the list's view, in its activity order, each as
    /// its title's monogram with its disc.
    public static func tasks(_ content: TaskListContent, view: TaskListView, selectedTaskID: String?) -> [[ListRailItem<String>]] {
        let sections = TaskListSections.sections(content.tasks ?? [], view: view, viewerUserID: content.viewerUserID)
        let items = sections.filter { $0.disc != .archived }.flatMap { section in
            section.tasks.map { task in
                ListRailItem(
                    target: task.id,
                    label: task.title,
                    mark: .task(section.disc, monogram: TaskMonogram.letters(task.title)),
                    isUnread: content.unreadTaskIDs.contains(task.id),
                    isSelected: task.id == selectedTaskID
                )
            }
        }
        return [items]
    }

    /// You: the viewer, then the settings rows that select a screen, as the
    /// hub lists them. Appearance and the app icon change in place, so they
    /// stay in the list.
    public static func you(_ data: SettingsData, selected: SettingsRoute?) -> [[ListRailItem<SettingsRoute>]] {
        let profile = ListRailItem(
            target: SettingsRoute.profile,
            label: data.viewer.displayName,
            mark: .person(name: data.viewer.displayName, avatarURL: data.viewer.avatarURL),
            isSelected: selected == .profile
        )
        let rows = settingsRows(canManageServer: data.canManageServer).map { route, label, icon in
            ListRailItem(target: route, label: label, mark: .icon(icon), isSelected: route == selected)
        }
        return [[profile], rows]
    }

    private static func projectItems<Target>(
        _ rows: [ProjectRowPresentation],
        selected: Target?,
        target: (String) -> Target
    ) -> [ListRailItem<Target>] {
        ProjectsFilter().apply(rows).map { row in
            ListRailItem(
                target: target(row.chatID),
                label: row.name,
                mark: .project(row.appearance),
                isUnread: row.isUnread,
                isSelected: target(row.chatID) == selected
            )
        }
    }

    private static func settingsRows(canManageServer: Bool) -> [(SettingsRoute, String, HausIconName)] {
        let automations: [(SettingsRoute, String, HausIconName)] = canManageServer
            ? [(.automations, "Automations", .reminder)]
            : []
        return automations + [
            (.drive(prefix: ""), "Drive", .folder),
            (.general, "General", .settings),
            (.notifications, "Notifications", .notification),
            (.captains, "Captains", .agents),
            (.models, "Models & connections", .skill),
            (.projects, "Projects", .channel),
            (.computers, "Devices", .computer),
            (.people, "People", .members),
            (.server, "Server", .server),
            (.appInfo, "About", .info),
        ]
    }
}
