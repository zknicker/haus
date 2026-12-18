import Foundation
import HausModels
import HausTransport

/// An Agent a claim can be reserved for (`claim.assignees`). People are never assignees.
package struct ClaimAssignee: Decodable, Sendable, Equatable {
    package let agentID: String
    package let displayName: String
    package let handle: String

    enum CodingKeys: String, CodingKey {
        case agentID = "agentId"
        case displayName, handle
    }
}

package struct ClaimFailure: LocalizedError {
    package let errorDescription: String?
}

extension Conversation {
    /// The claim as the Server last reported it on its message in the open chat.
    package func claim(messageID: String) -> MessageClaim? {
        messages?.first { $0.id == messageID }?.claim
    }

    package func claimAssignees(messageID: String) async throws -> [ClaimAssignee] {
        guard let ticket = scope.ticket else { throw CancellationError() }
        let list: [ClaimAssignee] = try await client.query(
            "claim.assignees", input: ClaimMessageInput(messageID: messageID, serverID: ticket.serverID))
        guard scope.isCurrent(ticket) else { throw CancellationError() }
        return list
    }

    /// Writes status and assignee against the version on screen. A finished claim cannot
    /// be reserved, so reopening moves status first and finishing moves it last.
    package func editClaim(messageID: String, status: ClaimStatus, assigneeID: String?) async throws {
        guard let ticket = scope.ticket, let chatID, selected?.isReadOnly != true,
            let claim = self.claim(messageID: messageID)
        else { throw ClaimFailure(errorDescription: "This claim can’t be changed here.") }
        let serverID = ticket.serverID
        var version = claim.version
        func assign() async throws {
            guard assigneeID != claim.assigneeAgentID else { return }
            let input = ClaimAssignInput(
                expectedVersion: version, messageID: messageID, serverID: serverID, assigneeID: assigneeID)
            let result: ClaimMutation = try await client.mutation("claim.assign", input: input)
            version = result.claim.version
        }
        func update() async throws {
            guard status != claim.status else { return }
            let input = ClaimUpdateInput(
                expectedVersion: version, messageID: messageID, serverID: serverID, patch: .init(status: status))
            let result: ClaimMutation = try await client.mutation("claim.update", input: input)
            version = result.claim.version
        }
        let finished: Set<ClaimStatus> = [.done, .closed]
        if finished.contains(claim.status), finished.contains(status), assigneeID != claim.assigneeAgentID {
            throw ClaimFailure(errorDescription: "Reopen the claim to change its assignee.")
        }
        do {
            if finished.contains(claim.status) {
                try await update()
                try await assign()
            } else {
                try await assign()
                try await update()
            }
        } catch {
            if scope.isCurrent(ticket), self.chatID == chatID { await transcript.refreshMessage(messageID)?.value }
            print("Claim edit failed", error.localizedDescription)
            if version != claim.version {
                let saved = finished.contains(claim.status) ? "status" : "assignee"
                throw ClaimFailure(errorDescription: "Only the \(saved) was saved. Reopen the claim to check it.")
            }
            throw ClaimFailure(errorDescription: "Couldn’t save the claim. Reopen it to check for changes.")
        }
        guard scope.isCurrent(ticket), self.chatID == chatID else { return }
        await transcript.refreshMessage(messageID)?.value
    }

    /// Drops the cached pages and reads the open chat again from the Server.
    package func reloadChat() {
        transcript.reset()
        didSelect()
    }

    func observeClaims(_ event: ClaimChangedEvent, scope input: ServerScopeInput) {
        guard event.serverID == input.serverID, event.chatID == chatID else { return }
        transcript.refreshMessage(event.messageID)
    }
}

private struct ClaimMessageInput: Encodable {
    let messageID, serverID: String
    enum CodingKeys: String, CodingKey {
        case messageID = "messageId"
        case serverID = "serverId"
    }
}

private struct ClaimMutation: Decodable {
    let claim: MessageClaim
}

private struct ClaimUpdateInput: Encodable {
    struct Patch: Encodable { let status: ClaimStatus }
    let expectedVersion: Int
    let messageID, serverID: String
    let patch: Patch
    enum CodingKeys: String, CodingKey {
        case expectedVersion, patch
        case messageID = "messageId"
        case serverID = "serverId"
    }
}

private struct ClaimAssignInput: Encodable {
    let expectedVersion: Int
    let messageID, serverID: String
    let assigneeID: String?

    private struct Ref: Encodable { let agentId: String }
    enum CodingKeys: String, CodingKey {
        case expectedVersion, assignee
        case messageID = "messageId"
        case serverID = "serverId"
    }

    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(expectedVersion, forKey: .expectedVersion)
        try container.encode(messageID, forKey: .messageID)
        try container.encode(serverID, forKey: .serverID)
        if let assigneeID { try container.encode(Ref(agentId: assigneeID), forKey: .assignee) }
        else { try container.encodeNil(forKey: .assignee) }
    }
}
