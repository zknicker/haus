import Foundation
import HausAppModel
import HausModels

/// One Task as its details dialog shows it: where it started, its subtasks and whether
/// it is archived. Every field comes from the Server's `task.get` and `task.list`.
package struct TaskDetails: Sendable, Equatable {
    package struct Subtask: Sendable, Equatable {
        package let id, shortID, title, status: String
    }

    package let id, shortID, title, status: String
    package let archived: Bool
    package let stoppedAgentID: String?
    package let version: Int
    package let chatID: String?
    package let origin: TaskOrigin?
    package let originPlace: String?
    package let parentTitle: String?
    package let subtasks: [Subtask]
}

/// A Task's place under the message it started from, as the Channel previews it.
package struct TaskBranch: Sendable, Equatable {
    package let taskID, shortID, title: String
    package let archived: Bool
    package let unread: Int
}

extension Conversation {
    /// Task links by origin message id, for the selected chat's loaded page.
    package var taskBranches: [String: [TaskBranch]] {
        Dictionary(grouping: transcript.taskPreviews, by: \.originMessageID).mapValues { previews in
            previews.map {
                TaskBranch(taskID: $0.taskID, shortID: $0.shortID, title: $0.title,
                         archived: $0.isArchived, unread: $0.unreadCount)
            }
        }
    }

    package func taskDetails(_ id: String) async throws -> TaskDetails {
        guard let ticket = scope.ticket else { throw TaskUnavailable() }
        let task: WireTask = try await client.query(
            "task.get", input: TaskGetInput(serverID: ticket.serverID, taskID: id))
        var children: [WireTask] = []
        for archived in [false, true] {
            let page: [WireTask] = try await client.query(
                "task.list", input: TaskListInput(serverID: ticket.serverID, archived: archived))
            children += page.filter { $0.parentTask?.id == id }
        }
        var stopped: String?
        if canStopAgents, task.archivedAt == nil, let agent = task.agentId {
            do {
                let delivery = try await client.call(
                    AgentProcedures.deliveryState, AgentTarget(agentID: agent, serverID: ticket.serverID))
                if delivery.agentID == agent, delivery.stopped { stopped = agent }
            } catch {
                // A missing delivery snapshot must not block opening the Task.
                if !Task.isCancelled { print("Task delivery unavailable", error.localizedDescription) }
            }
        }
        guard scope.isCurrent(ticket), task.id == id else { throw TaskUnavailable() }
        let place = task.origin.flatMap { origin in chats.first { $0.id == origin.chatID } }
        return TaskDetails(
            id: task.id, shortID: task.shortId, title: task.title, status: task.status,
            archived: task.archivedAt != nil, stoppedAgentID: stopped, version: task.version, chatID: task.chatId,
            origin: task.origin, originPlace: place?.sidebarTitle,
            parentTitle: task.parentTask?.title,
            subtasks: children.sorted { $0.shortId < $1.shortId }.map {
                .init(id: $0.id, shortID: $0.shortId, title: $0.title, status: $0.status)
            })
    }

    /// Archives the Task with the version the reader saw, then rereads every place it shows.
    package func archiveTask(_ details: TaskDetails) async throws {
        guard let ticket = scope.ticket else { throw TaskUnavailable() }
        _ = try await client.call(
            TaskProcedures.archive,
            TaskArchiveInput(expectedVersion: details.version, serverID: ticket.serverID, taskID: details.id))
        guard scope.isCurrent(ticket) else { throw TaskUnavailable() }
        refreshTasks()
        loadMessages()
        if let section = sections.current { sections.show(section, chats: chats) }
    }

    /// Whether the Task has a chat page this window can open now.
    package func canOpenTask(_ id: String) -> Bool { sidebar.tasks.contains { $0.id == id && $0.chatID != nil } }

    private struct TaskUnavailable: LocalizedError {
        var errorDescription: String? { "This Task is no longer available." }
    }
}

private struct WireTask: Decodable, Sendable {
    struct Parent: Decodable, Sendable {
        let id, shortId, title: String
    }

    let id, shortId, title, activity: String
    let archivedAt: String?
    let version: Int
    let chatId, agentId: String?
    let origin: TaskOrigin?
    let parentTask: Parent?

    var status: String { archivedAt != nil ? "Archived" : activity.capitalized }
}
