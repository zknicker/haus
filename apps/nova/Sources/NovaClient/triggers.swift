import Foundation
import HausAppModel
import HausModels
import HausTransport

/// A webhook Trigger the Server just minted. The secret exists only in this answer.
package struct MintedTrigger: Decodable, Sendable {
    package let trigger: Trigger
    package let url: String
    package let secret: String
}

/// One test fire's receipt. A test fire rides the same path as a real one.
package struct TriggerTestReceipt: Decodable, Sendable {
    package let fireId: String
}

/// Operator Trigger reads and writes for one Captain. Every call names the current
/// Server and refuses an answer that arrives after the Server changed.
extension Conversation {
    package var canManageTriggers: Bool { server.map { $0.role == .owner || $0.role == .admin } ?? false }

    package func triggers(agentID: String) async throws -> [Trigger] {
        try await scoped { serverID in
            try await client.query("trigger.list", input: TriggerListInput(agentId: agentID, serverId: serverID))
        }
    }

    package func createWebhookTrigger(agentID: String, title: String, instruction: String) async throws -> MintedTrigger {
        let instruction = instruction.trimmingCharacters(in: .whitespacesAndNewlines)
        let minted: MintedTrigger = try await scoped { serverID in
            try await client.mutation("trigger.create", input: TriggerCreateInput(
                agentId: agentID, instruction: instruction.isEmpty ? nil : instruction, kind: "webhook",
                serverId: serverID, title: title.trimmingCharacters(in: .whitespacesAndNewlines)))
        }
        guard minted.trigger.kind == "webhook", !minted.secret.isEmpty else { throw TriggerError.invalidReceipt }
        return minted
    }

    package func testTrigger(_ triggerID: String) async throws -> String {
        let receipt: TriggerTestReceipt = try await scoped { serverID in
            try await client.mutation("trigger.test", input: TriggerIDInput(serverId: serverID, triggerId: triggerID))
        }
        return receipt.fireId
    }

    package func triggerRuns(_ triggerID: String) async throws -> [TriggerFire] {
        try await scoped { serverID in
            try await client.query("trigger.runs", input: TriggerIDInput(serverId: serverID, triggerId: triggerID))
        }
    }

    package func setTrigger(_ triggerID: String, armed: Bool) async throws -> Trigger {
        let result: TriggerResult = try await scoped { serverID in
            try await client.mutation("trigger.setStatus", input: TriggerStatusInput(
                serverId: serverID, status: armed ? "armed" : "disabled", triggerId: triggerID))
        }
        guard result.trigger.id == triggerID, (result.trigger.status == .armed) == armed else {
            throw TriggerError.invalidReceipt
        }
        return result.trigger
    }

    private func scoped<Output>(_ call: (String) async throws -> Output) async throws -> Output {
        guard let ticket = scope.ticket else { throw ServerScopeError.serverUnavailable }
        let output = try await call(ticket.serverID)
        try Task.checkCancellation()
        guard scope.isCurrent(ticket) else { throw CancellationError() }
        return output
    }
}

package enum TriggerError: LocalizedError {
    case invalidReceipt

    package var errorDescription: String? {
        "The Server returned a different Trigger. Reopen Triggers to check the change."
    }
}

private struct TriggerResult: Decodable {
    let trigger: Trigger
}

private struct TriggerListInput: Encodable {
    let agentId, serverId: String
}

private struct TriggerIDInput: Encodable {
    let serverId, triggerId: String
}

private struct TriggerStatusInput: Encodable {
    let serverId, status, triggerId: String
}

/// Synthesized encoding omits a nil instruction, which the strict Server schema requires.
private struct TriggerCreateInput: Encodable {
    let agentId: String
    let instruction: String?
    let kind, serverId, title: String
}
