import HausAppModel
import HausModels
import HausUI
import SwiftUI

/// The list column's state, kept per Server, and the rail each tab draws in
/// its place (specs/ios-app.md, iPhone Duo). Every rail leads with the
/// Captains; Search has no rail.
extension AuthenticatedHausView {
    /// Each tab's own column: one value per tab, so a tab with no rail never
    /// inherits another's and hiding one list leaves the others.
    func listColumn(_ tab: HausTab) -> Binding<ListColumn> {
        let columns = store.lifecycle.listColumns
        let serverID = store.activeServer?.id
        return Binding(
            get: { columns.column(serverID: serverID, tab: tab) },
            set: { column in
                guard let serverID else { return }
                withAnimation(.smooth(duration: 0.3)) { columns.save(column, serverID: serverID, tab: tab) }
            }
        )
    }

    /// A Task's mark is its Project's, which needs `project.list`.
    func rail(_ tab: HausTab) -> some View {
        railMarks(tab).task {
            if store.projects.projects == nil { await store.projects.load() }
        }
    }

    @ViewBuilder
    private func railMarks(_ tab: HausTab) -> some View {
        switch tab {
        case .home:
            ListRail(
                groups: ListRails.conversations(
                    captains: store.captainTiles,
                    projects: store.homeSidebar?.projects ?? [],
                    filter: nil,
                    selected: railTarget(tab)
                ),
                onCompose: askAnything,
                onSelect: openRailTarget
            )
        case .projects:
            ListRail(
                groups: ListRails.conversations(
                    captains: store.captainTiles,
                    projects: store.projectRows,
                    filter: projectsFilter,
                    selected: railTarget(tab)
                ),
                onCompose: askAnything,
                onSelect: openRailTarget
            )
        case .tasks:
            ListRail(
                groups: ListRails.tasks(
                    captains: store.captainTiles,
                    projects: store.projectRows,
                    content: store.taskListContent(for: router.tasksView),
                    view: router.tasksView,
                    selected: railTarget(.tasks)
                ),
                onCompose: askAnything,
                onSelect: openRailTarget
            )
        case .you:
            ListRail(groups: youRail, onCompose: nil, onSelect: openRailTarget)
        case .search:
            EmptyView()
        }
    }

    private var youRail: [[ListRailItem]] {
        guard let data = store.settingsData else { return [] }
        let selected = YouStack.row(selection: railSelection(.you)).map(ListRailTarget.settings)
        return ListRails.you(data, captains: store.captainTiles, selected: selected)
    }

    private var askAnything: () -> Void {
        { router.composeTask() }
    }

    /// A Captain opens its DM and a Project its Chat from any tab's rail; a
    /// settings row selects its screen beside You's list.
    private func openRailTarget(_ target: ListRailTarget) {
        switch target {
        case .captain(let agentID): router.open(.captain(agentID: agentID))
        case .chat(let chatID): router.open(route(forChatID: chatID))
        case .settings(let route): router.open(YouStack.route(route))
        }
    }

    private func railSelection(_ tab: HausTab) -> HausRoute? {
        guard case let .split(selection, _, _) = router.panes(tab) else { return nil }
        return selection
    }

    /// The mark for what the detail shows. A Task has no mark of its own, so
    /// its Project's mark holds the selection.
    private func railTarget(_ tab: HausTab) -> ListRailTarget? {
        switch railSelection(tab)?.conversation {
        case .captain(let agentID)?: .captain(agentID)
        case .chat(let chatID)?: .chat(chatID)
        case .task(let taskID)?: taskProjectChatID(taskID).map(ListRailTarget.chat)
        case nil: nil
        }
    }

    private func taskProjectChatID(_ taskID: String) -> String? {
        guard let projectID = store.tasks.record(taskID: taskID)?.projectID else { return nil }
        return store.projectRows.first { $0.projectID == projectID }?.chatID
    }

    var selectedHomeTarget: HomeRowTarget? {
        switch railSelection(.home)?.conversation {
        case .captain(let agentID)?: .captain(agentID)
        case .chat(let chatID)?: .chat(chatID)
        case .task(let taskID)?: .task(taskID)
        case nil: nil
        }
    }
}
