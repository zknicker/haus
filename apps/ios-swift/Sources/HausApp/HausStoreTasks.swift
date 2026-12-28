import Foundation
import HausModels
import OSLog

/// Task reads live in `TasksModel`; these are the names the views use.
extension HausStore {
    func taskDetail(taskID: String) -> TaskDetail? {
        tasks.detailsByID[taskID]
    }

    func reloadTaskDetail(taskID: String) async throws {
        try await tasks.reloadDetail(taskID: taskID)
    }

    /// A Task with no answer yet shows no repo; a failed read is logged.
    func loadTaskCheckouts(taskID: String) async {
        do {
            try await tasks.reloadCheckouts(taskID: taskID)
        } catch is CancellationError {
            return
        } catch {
            Self.logger.warning("Task checkouts read failed: \(error.localizedDescription, privacy: .public)")
        }
    }

    func activeServerID() throws -> String {
        guard let serverID = activeServer?.id else { throw HausStoreError.serverUnavailable }
        return serverID
    }
}
