import HausModels
import HausUI
import SwiftUI

/// The Tasks tab's root, reading through the store: mount it at the root of
/// the Tasks tab's stack. `view` and `captainID` are the router's, so they survive the tab.
struct TasksTabScreen: View {
    let store: HausStore
    @Binding var view: TaskListView
    @Binding var captainID: String?
    let selectedTaskID: String?
    let viewer: ViewerToolbarItem
    let onOpenTask: (String) -> Void
    let onNewTask: (() -> Void)?

    var body: some View {
        TaskListScreen(
            content: store.taskListContent(for: view),
            view: $view,
            captain: captainID.map(store.taskCaptainFilter),
            onRemoveCaptain: { captainID = nil },
            selectedTaskID: selectedTaskID,
            viewer: viewer,
            onRefresh: { await store.loadTaskList(view) },
            onOpenTask: onOpenTask,
            onNewTask: onNewTask
        )
        .task(id: TaskListLoad(serverID: store.scope.serverID, view: view)) {
            await store.loadTaskList(view)
        }
    }
}

private struct TaskListLoad: Hashable {
    let serverID: String?
    let view: TaskListView
}
