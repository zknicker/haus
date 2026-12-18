import Foundation
import HausModels
import HausTransport

/// One stored revision of a Drive file, as `artifact.versions` reports it.
package struct FileRevision: Decodable, Sendable, Equatable {
    package enum Author: Sendable, Equatable { case agent(String), user(String), haus }

    package let artifactID, revisionID, path, filename, updatedAt, sha256: String
    package let number, size: Int
    package let author: Author

    enum CodingKeys: String, CodingKey {
        case path, filename, sha256, author
        case artifactID = "artifact_id"
        case revisionID = "revision_id"
        case updatedAt = "updated_at"
        case number = "revision_number"
        case size = "size_bytes"
    }

    private enum AuthorKeys: String, CodingKey {
        case type
        case agentID = "agent_id"
        case userID = "user_id"
    }

    package init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        artifactID = try container.decode(String.self, forKey: .artifactID)
        revisionID = try container.decode(String.self, forKey: .revisionID)
        path = try container.decode(String.self, forKey: .path)
        filename = try container.decode(String.self, forKey: .filename)
        updatedAt = try container.decode(String.self, forKey: .updatedAt)
        sha256 = try container.decode(String.self, forKey: .sha256)
        number = try container.decode(Int.self, forKey: .number)
        size = try container.decode(Int.self, forKey: .size)
        let author = try container.nestedContainer(keyedBy: AuthorKeys.self, forKey: .author)
        switch try author.decode(String.self, forKey: .type) {
        case "agent": self.author = .agent(try author.decode(String.self, forKey: .agentID))
        case "user": self.author = .user(try author.decode(String.self, forKey: .userID))
        case "haus": self.author = .haus
        case let other:
            throw DecodingError.dataCorruptedError(
                forKey: .type, in: author, debugDescription: "Unknown revision author \(other)")
        }
    }
}

/// A file's revisions, newest first. The first one is the file as it reads now.
package struct FileHistory: Sendable, Equatable {
    package let artifactID, path: String
    package let revisions: [FileRevision]
    package var current: FileRevision? { revisions.first }
}

/// What a revision reads as text, or why it has no inline text.
package enum FileText: Sendable, Equatable {
    case text(String), tooLarge, binary
}

package struct FileRevisionFailure: LocalizedError {
    package let errorDescription: String?
}

extension Conversation {
    /// Reads the live file at a Drive path and its stored revisions.
    package func fileHistory(path: String) async throws -> FileHistory {
        guard let ticket = scope.ticket else { throw Self.unavailable }
        let live: RecordResult = try await client.query(
            "artifact.byPath", input: ByPathInput(path: path, serverID: ticket.serverID))
        let page: VersionsResult = try await client.query(
            "artifact.versions",
            input: TargetInput(artifactID: live.artifact.artifactID, serverID: ticket.serverID))
        guard scope.isCurrent(ticket), page.versions.allSatisfy({ $0.artifactID == live.artifact.artifactID }),
            page.versions.first?.revisionID == live.artifact.revisionID
        else { throw Self.unavailable }
        return FileHistory(artifactID: live.artifact.artifactID, path: live.artifact.path, revisions: page.versions)
    }

    package func fileText(_ revision: FileRevision) async throws -> FileText {
        guard let ticket = scope.ticket else { throw Self.unavailable }
        let result: TextResult = try await client.query(
            "artifact.text",
            input: TextInput(artifactID: revision.artifactID, revisionID: revision.revisionID, serverID: ticket.serverID))
        guard scope.isCurrent(ticket) else { throw Self.unavailable }
        switch result.status {
        case "text":
            guard let text = result.text else { throw Self.unavailable }
            return .text(text)
        case "too_large": return .tooLarge
        case "binary": return .binary
        default: throw FileRevisionFailure(errorDescription: "The Server sent an unknown preview.")
        }
    }

    /// Publishes an older revision's bytes as a new revision on top of the current one.
    package func restoreRevision(_ revision: FileRevision) async throws -> FileRevision {
        guard let ticket = scope.ticket else { throw Self.unavailable }
        let result: RecordResult = try await client.mutation(
            "artifact.restore",
            input: TextInput(artifactID: revision.artifactID, revisionID: revision.revisionID, serverID: ticket.serverID))
        guard scope.isCurrent(ticket), result.artifact.artifactID == revision.artifactID else { throw Self.unavailable }
        return result.artifact
    }

    private static var unavailable: FileRevisionFailure {
        FileRevisionFailure(errorDescription: "This file is no longer available.")
    }
}

private struct RecordResult: Decodable { let artifact: FileRevision }
private struct VersionsResult: Decodable { let versions: [FileRevision] }

private struct TextResult: Decodable {
    let status: String
    let text: String?
}

private struct ByPathInput: Encodable {
    let path, serverID: String
    enum CodingKeys: String, CodingKey {
        case path
        case serverID = "serverId"
    }
}

private struct TargetInput: Encodable {
    let artifactID, serverID: String
    enum CodingKeys: String, CodingKey {
        case artifactID = "artifact_id"
        case serverID = "serverId"
    }
}

private struct TextInput: Encodable {
    let artifactID, revisionID, serverID: String
    enum CodingKeys: String, CodingKey {
        case artifactID = "artifact_id"
        case revisionID = "revision_id"
        case serverID = "serverId"
    }
}
