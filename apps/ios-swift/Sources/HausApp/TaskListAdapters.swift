import Foundation
import HausAppModel
import HausModels
import HausUI

/// The Tasks tab and the Task chat's editing, read from `TasksModel` and the
/// Server directory.
extension HausStore {
    func taskListContent(for view: TaskListView) -> TaskListContent {
        let list = tasks.list.flatMap { $0.archived == view.isArchived ? $0.tasks : nil }
        return TaskListContent(
            tasks: list,
            projects: Dictionary((tasks.projects ?? []).map { project in
                (project.id, TaskListProject(name: project.name, appearance: ProjectAppearance(project)))
            }) { first, _ in first },
            unreadTaskIDs: Set((tasks.unreadTasks ?? []).compactMap(\.task?.taskID)),
            starters: taskStarters(list ?? [])
        )
    }

    /// The Tasks tab's Captain filter, by the Captain's name while it is known.
    func taskCaptainFilter(_ captainID: String) -> TaskCaptainFilter {
        TaskCaptainFilter(captainID: captainID, name: agentsByID[captainID]?.displayName ?? captainID)
    }

    /// Each Task's creator: a Captain by its mark, a person by their avatar.
    private func taskStarters(_ list: [TaskRecord]) -> [TaskActor: TaskStarter] {
        Set(list.map(\.createdBy)).reduce(into: [:]) { starters, actor in
            switch actor {
            case .agent(let agentID):
                starters[actor] = .captain(
                    agentsByID[agentID].map(captainIdentity) ?? CaptainIdentity(id: agentID, name: "Captain", avatarURL: nil)
                )
            case .user(let userID):
                starters[actor] = .person(
                    name: personName(userID),
                    avatarURL: membersByID[userID].flatMap { resolvedAvatarURL($0.avatarURL) }
                )
            }
        }
    }

    /// Reads the tab's list, plus the Projects its rows name.
    func loadTaskList(_ view: TaskListView) async {
        guard activeServer != nil else { return }
        await tasks.loadList(archived: view.isArchived)
    }

    func taskChatEditing(taskID: String) -> TaskChatEditing? {
        guard let detail = tasks.detailsByID[taskID] else { return nil }
        let task = detail.task
        return TaskChatEditing(
            task: task,
            isFollowed: detail.followed,
            pullRequests: detail.pullRequests,
            rename: { [tasks] title in try await tasks.rename(task, to: title) },
            setArchived: { [tasks] archived in try await tasks.setArchived(archived, of: task) },
            setFollow: { [tasks] followed in try await tasks.setFollow(followed, taskID: task.id) }
        )
    }

    /// Model labels from the runner's catalog, by model id.
    var taskModelLabels: [String: String] {
        let models = (modelConnections?.runtimeCatalog ?? []).flatMap(\.models)
        return Dictionary(models.map { ($0.id, $0.label) }) { first, _ in first }
    }
}
