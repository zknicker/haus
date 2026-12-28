import Foundation
import HausModels

/// One section of the Tasks tab: an activity status's active Tasks, or the
/// archived ones.
public struct TaskListSection: Identifiable, Hashable, Sendable {
    public let disc: TaskDiscState
    public let tasks: [TaskRecord]

    public var id: TaskDiscState { disc }
    public var title: String { disc.label }
}

/// How the Tasks tab groups a `task.list` answer.
///
/// A list keeps the web App's Tasks page order: newest first by when each
/// started, or for archived Tasks when each was archived. Active lists group
/// by activity in the desktop's order: Working, Waiting, Idle, Failed
/// (`tasks-page-model.ts`).
public enum TaskListSections {
    public static let statusOrder: [TaskActivityStatus] = [.working, .waiting, .idle, .failed]

    public static func sections(_ tasks: [TaskRecord], view: TaskListView, captainID: String? = nil) -> [TaskListSection] {
        let shown = ordered(filter(tasks, view: view).filter { captainID == nil || $0.captainID == captainID })
        guard !view.isArchived else {
            return shown.isEmpty ? [] : [TaskListSection(disc: .archived, tasks: shown)]
        }
        let grouped = Dictionary(grouping: shown.filter { !$0.isArchived }, by: \.status)
        return statusOrder.compactMap { status in
            grouped[status].map { TaskListSection(disc: .active(status), tasks: $0) }
        }
    }

    /// My tasks are the ones the reader follows; every other view lists all.
    static func filter(_ tasks: [TaskRecord], view: TaskListView) -> [TaskRecord] {
        guard view == .mine else { return tasks }
        return tasks.filter(\.followed)
    }

    static func ordered(_ tasks: [TaskRecord]) -> [TaskRecord] {
        TaskRecord.pageOrdered(tasks)
    }

    public static func emptyTitle(_ view: TaskListView) -> String {
        view.isArchived ? "No archived tasks" : "No tasks yet"
    }

    public static func emptyMessage(_ view: TaskListView) -> String? {
        view.isArchived ? nil : "Start one from Home, or ask a Captain to."
    }
}
