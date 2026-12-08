import Foundation
import HausModels

/// What the Tasks tab draws from. `tasks` is nil until the list for the view
/// in force has loaded, so the tab stays blank rather than empty.
public struct TaskListContent: Sendable {
    public let tasks: [TaskRecord]?
    /// Project names, by Project id.
    public let projectNames: [String: String]
    /// Machine names, by Computer id.
    public let machineNames: [String: String]
    /// Model labels, by model id.
    public let modelLabels: [String: String]
    public let unreadTaskIDs: Set<String>
    /// Who started each Task, by its `createdBy`.
    public let starters: [TaskActor: TaskStarter]
    /// The Machine shows on a row only when the list spans several.
    let showsMachines: Bool

    public init(
        tasks: [TaskRecord]?,
        projectNames: [String: String] = [:],
        machineNames: [String: String] = [:],
        modelLabels: [String: String] = [:],
        unreadTaskIDs: Set<String> = [],
        starters: [TaskActor: TaskStarter] = [:]
    ) {
        self.tasks = tasks
        self.projectNames = projectNames
        self.machineNames = machineNames
        self.modelLabels = modelLabels
        self.unreadTaskIDs = unreadTaskIDs
        self.starters = starters
        showsMachines = Set((tasks ?? []).compactMap(\.computerID)).count > 1
    }

    /// The desktop row's facts: the Project, the model, the Machine when the
    /// list spans several, then the age.
    func metaPieces(_ task: TaskRecord, now: Date) -> [String] {
        let model = task.model.map { modelLabels[$0] ?? $0 }
        let machine = showsMachines ? task.computerID.flatMap { machineNames[$0] } : nil
        return [projectNames[task.projectID], model, machine, HausCompactRelativeTime.label(for: task.createdAt, now: now)]
            .compactMap(\.self)
    }
}
