import Foundation
import HausModels
import HausTransport

/// The Server's repos and a repo's branches, for starting a Task on one, as
/// desktop's Home pickers read `repo.list` and `repo.branches`.
extension HausStore {
    func loadRepoNames() async -> [String]? {
        guard let serverID = activeServer?.id else { return nil }
        do {
            return try await client.call(RepoProcedures.list, ServerScopeInput(serverID: serverID)).repos.map(\.repository)
        } catch is CancellationError {
            return nil
        } catch {
            Self.logger.warning("Repo list failed: \(error.localizedDescription, privacy: .public)")
            return nil
        }
    }

    func loadRepoBranches(_ repository: String) async -> RepoBranches? {
        guard let serverID = activeServer?.id else { return nil }
        do {
            return try await client.call(RepoProcedures.branches, RepoBranchesInput(repository: repository, serverID: serverID))
        } catch is CancellationError {
            return nil
        } catch {
            Self.logger.warning("Repo branches failed: \(error.localizedDescription, privacy: .public)")
            return .unavailable
        }
    }
}
