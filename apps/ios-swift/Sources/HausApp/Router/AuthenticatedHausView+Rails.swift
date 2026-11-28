import HausAppModel
import HausModels
import HausUI
import SwiftUI

/// The list column's state, kept per Server, and the rail each tab draws in
/// its place (specs/ios-app.md, iPhone Duo). Every rail leads with the
/// Captains; Search has no rail.
extension AuthenticatedHausView {
    var listColumn: Binding<ListColumn> {
        let columns = store.lifecycle.listColumns
        let serverID = store.activeServer?.id
        return Binding(
            get: { columns.column(serverID: serverID) },
            set: { column in
                guard let serverID else { return }
                withAnimation(.smooth(duration: 0.3)) { columns.save(column, serverID: serverID) }
            }
        )
    }

    @ViewBuilder
    func rail(_ tab: HausTab) -> some View {
        switch tab {
        case .home, .projects:
            ListRail(
                groups: ListRails.conversations(
                    captains: store.captainTiles,
                    projects: store.projectRows,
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

    private func railTarget(_ tab: HausTab) -> ListRailTarget? {
        switch railSelection(tab)?.conversation {
        case .captain(let agentID)?: .captain(agentID)
        case .chat(let chatID)?: .chat(chatID)
        case .task?, nil: nil
        }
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
