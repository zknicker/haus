import Foundation
import HausAppModel
import HausModels
import HausTransport

/// One Drive file and its public link as the Server last reported them. A nil link means
/// the file is private to the Server's members.
package struct FileSharing: Equatable, Sendable {
    package let artifactID: String
    package let filename: String
    package let path: String
    package var link: ArtifactPublicLink?

    package var isPublic: Bool { link != nil }
    package var canDisable: Bool { link?.canDisable ?? false }
}

package struct FileSharingFailure: LocalizedError {
    package let errorDescription: String?
}

extension Conversation {
    /// Reads the file at a Drive path, then its public link, for the current Server.
    package func fileSharing(path: String) async throws -> FileSharing {
        guard let ticket = scope.ticket else { throw ServerScopeError.serverUnavailable }
        let file: FileByPath = try await client.query(
            "artifact.byPath", input: FileByPathInput(path: path, serverID: ticket.serverID))
        let id = file.artifact.artifactID
        let result: PublicLinkResult = try await client.query(
            "artifact.publicLink", input: PublicLinkInput(artifactID: id, serverID: ticket.serverID))
        guard scope.isCurrent(ticket) else { throw ServerScopeError.serverUnavailable }
        guard result.artifactID == id else { throw FileSharingFailure(errorDescription: "The Server answered for another file.") }
        return FileSharing(artifactID: id, filename: file.artifact.filename, path: file.artifact.path, link: result.link)
    }

    /// Creates the file's public link, or returns the one that already exists.
    package func sharePublicLink(artifactID: String) async throws -> ArtifactPublicLink {
        let result = try await publicLinkMutation("artifact.share", artifactID: artifactID)
        guard let link = result.link else {
            throw FileSharingFailure(errorDescription: "The Server returned no public link.")
        }
        return link
    }

    /// Turns the file's public link off. Anyone holding the old link loses access.
    package func disablePublicLink(artifactID: String) async throws {
        let result = try await publicLinkMutation("artifact.unshare", artifactID: artifactID)
        guard result.link == nil else {
            throw FileSharingFailure(errorDescription: "The public link is still on.")
        }
    }

    private func publicLinkMutation(_ path: String, artifactID: String) async throws -> PublicLinkResult {
        guard let ticket = scope.ticket else { throw ServerScopeError.serverUnavailable }
        let result: PublicLinkResult = try await client.mutation(
            path, input: PublicLinkInput(artifactID: artifactID, serverID: ticket.serverID))
        guard scope.isCurrent(ticket), result.artifactID == artifactID else {
            throw ServerScopeError.serverUnavailable
        }
        return result
    }
}

private struct FileByPathInput: Encodable {
    let path, serverID: String
    enum CodingKeys: String, CodingKey {
        case path
        case serverID = "serverId"
    }
}

private struct FileByPath: Decodable {
    struct Artifact: Decodable {
        let artifactID, filename, path: String
        enum CodingKeys: String, CodingKey {
            case filename, path
            case artifactID = "artifact_id"
        }
    }
    let artifact: Artifact
}

private struct PublicLinkInput: Encodable {
    let artifactID, serverID: String
    enum CodingKeys: String, CodingKey {
        case artifactID = "artifact_id"
        case serverID = "serverId"
    }
}

private struct PublicLinkResult: Decodable {
    let artifactID: String
    let link: ArtifactPublicLink?
    enum CodingKeys: String, CodingKey {
        case link
        case artifactID = "artifact_id"
    }
}
