import Foundation
import HausModels

/// How many active Tasks each Project holds, by Project id, from `task.listActive`.
public enum ProjectTaskCounts {
    public static func active(_ tasks: [TaskRecord]) -> [String: Int] {
        tasks.reduce(into: [:]) { counts, task in
            guard !task.isArchived else { return }
            counts[task.projectID, default: 0] += 1
        }
    }
}
