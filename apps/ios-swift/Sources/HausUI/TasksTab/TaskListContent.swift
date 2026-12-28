import Foundation
import HausModels

/// What the Tasks tab draws from. `tasks` is nil until the list for the view
/// in force has loaded, so the tab stays blank rather than empty.
public struct TaskListContent: Sendable {
    public let tasks: [TaskRecord]?
    /// The Projects its rows name, by Project id.
    public let projects: [String: TaskListProject]
    public let unreadTaskIDs: Set<String>
    /// Who created each Task, by its `createdBy`.
    public let starters: [TaskActor: TaskStarter]

    public init(
        tasks: [TaskRecord]?,
        projects: [String: TaskListProject] = [:],
        unreadTaskIDs: Set<String> = [],
        starters: [TaskActor: TaskStarter] = [:]
    ) {
        self.tasks = tasks
        self.projects = projects
        self.unreadTaskIDs = unreadTaskIDs
        self.starters = starters
    }
}

/// A Project as a Task row's badge draws it.
public struct TaskListProject: Hashable, Sendable {
    public let name: String
    public let appearance: ProjectAppearance

    public init(name: String, appearance: ProjectAppearance) {
        self.name = name
        self.appearance = appearance
    }
}

/// The one Captain the Tasks tab is narrowed to.
public struct TaskCaptainFilter: Hashable, Sendable {
    public let captainID: String
    public let name: String

    public init(captainID: String, name: String) {
        self.captainID = captainID
        self.name = name
    }
}
