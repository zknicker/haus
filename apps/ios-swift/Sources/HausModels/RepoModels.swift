import Foundation

/// One repo on the Server's list (`repo.list`), read only for its name: a
/// Task can start on it.
public struct RepoListEntry: Decodable, Hashable, Sendable {
    public let repository: String

    public init(repository: String) {
        self.repository = repository
    }
}

public struct RepoList: Decodable, Hashable, Sendable {
    public let repos: [RepoListEntry]
}

public struct RepoBranchesInput: Encodable, Equatable, Sendable {
    public let repository: String
    public let serverID: String

    public init(repository: String, serverID: String) {
        self.repository = repository
        self.serverID = serverID
    }

    enum CodingKeys: String, CodingKey {
        case repository
        case serverID = "serverId"
    }
}

/// `repo.branches`: the repo's default branch and its others, or
/// `unavailable` when the Server's GitHub App cannot read them.
public enum RepoBranches: Decodable, Hashable, Sendable {
    case ready(defaultBranch: String, branches: [String])
    case unavailable

    enum CodingKeys: String, CodingKey {
        case branches, defaultBranch, status
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        switch try container.decode(String.self, forKey: .status) {
        case "ready":
            self = .ready(
                defaultBranch: try container.decode(String.self, forKey: .defaultBranch),
                branches: try container.decode([String].self, forKey: .branches)
            )
        case "unavailable":
            self = .unavailable
        case let status:
            throw DecodingError.dataCorruptedError(
                forKey: .status, in: container, debugDescription: "Unknown branches status \(status)."
            )
        }
    }

    /// The default branch first, then the rest, as the desktop branch picker lists them.
    public var names: [String] {
        guard case .ready(let defaultBranch, let branches) = self else { return [] }
        return [defaultBranch] + branches.filter { $0 != defaultBranch }
    }

    public var defaultBranch: String? {
        guard case .ready(let defaultBranch, _) = self else { return nil }
        return defaultBranch
    }
}

public enum RepoProcedures {
    public static let list = HausProcedure<ServerScopeInput, RepoList>.query("repo.list")
    public static let branches = HausProcedure<RepoBranchesInput, RepoBranches>.query("repo.branches")
}
