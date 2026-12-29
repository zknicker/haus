import HausAppModel
import HausModels
import HausUI
import SwiftUI

/// The Task beside its conversation: its pane,
/// and the More menu its conversation's bar shows for it.
extension AuthenticatedHausView {
    func taskPane(_ taskID: String, tab: HausTab) -> some View {
        Group {
            if let pane = store.taskPane(taskID: taskID) {
                TaskPaneView(
                    pane: pane,
                    actions: TaskPaneActions(
                        loadFiles: { [store] agentID in await store.taskFiles(agentID: agentID) },
                        openFile: { router.present(.driveFile(path: $0.metadata.path)) },
                        openOrigin: { openTaskStart(taskID) },
                        close: { router.closeSidePane(tab) }
                    )
                )
                .id(taskID)
            } else {
                Color.clear
            }
        }
        .task(id: taskID) { try? await store.reloadTaskDetail(taskID: taskID) }
        .task(id: taskID) { await store.loadTaskCheckouts(taskID: taskID) }
    }

    func taskModeChrome(_ taskID: String) -> TaskModeChromePresentation {
        TaskModeChromePresentation(
            editing: store.taskChatEditing(taskID: taskID),
            originLabel: store.taskStartedBy(taskID: taskID)?.place,
            onOpenOrigin: { openTaskStart(taskID) },
            onOpenPullRequest: { openPullRequest($0, taskID: taskID) }
        )
    }
}
