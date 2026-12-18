import Foundation
import HausAppModel
import HausModels
import HausTransport

/// What the Drive viewer shows for one page card, read from the Server by path.
package enum DrivePage: Equatable, Sendable {
    case ready(path: String, revisionID: String, html: String)
    case missing
    case unreadable(String)
}

extension PageFence {
    /// `drive/<path>` names the Drive path; a pre-Drive `workbench/<file>` lives under the author's handle.
    package func drivePath(authorHandle: String?) -> String? {
        let parts = path.split(separator: "/", maxSplits: 1).map(String.init)
        guard parts.count == 2 else { return nil }
        if parts[0] == "drive" { return parts[1] }
        guard parts[0] == "workbench", let authorHandle else { return nil }
        return "agents/\(authorHandle)/\(path)"
    }
}

extension Conversation {
    /// Reads the page's Drive record and text for the current Server.
    package func drivePage(_ page: PageFence, authorAgentID: String?) async throws -> DrivePage {
        guard let ticket = scope.ticket else { throw ServerScopeError.serverUnavailable }
        let handle = authorAgentID.flatMap { id in sidebar.agents.first { $0.id == id }?.handle }
        guard let path = page.drivePath(authorHandle: handle),
            let input = ArtifactByPathInput(path: path, revisionID: page.revision, serverID: ticket.serverID)
        else { return .missing }
        let record: ArtifactRecord
        do {
            record = try await client.call(DriveProcedures.byPath, input).artifact
        } catch let error as TRPCError where error.domainCode == "NOT_FOUND" {
            return .missing
        }
        let metadata = record.metadata
        let text = try await client.call(DriveProcedures.text, ArtifactTextInput(
            artifactID: metadata.artifactID, revisionID: metadata.revisionID, serverID: ticket.serverID))
        try Task.checkCancellation()
        guard scope.isCurrent(ticket) else { throw ServerScopeError.serverUnavailable }
        switch text {
        case .text(let html): return .ready(path: metadata.path, revisionID: metadata.revisionID, html: html)
        case .tooLarge: return .unreadable("This page is too large to preview.")
        case .binary: return .unreadable("This file is not a readable page.")
        }
    }
}
