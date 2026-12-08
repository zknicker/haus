import Foundation
import Testing
@testable import HausModels

@Suite("Captain profile writes")
struct AgentProfileControlModelsTests {
    @Test("A conversation style change leaves an untouched field out and sends null to clear one")
    func conversationStyleChange() throws {
        let untouched = UpdateAgentConversationStyleInput(agentID: "a1", serverID: "s1", conversationStyle: nil, signatureEmoji: .some("🦊"))
        #expect(try json(untouched) == #"{"agentId":"a1","serverId":"s1","signatureEmoji":"🦊"}"#)

        let cleared = UpdateAgentConversationStyleInput(agentID: "a1", serverID: "s1", conversationStyle: .some(nil), signatureEmoji: .some(nil))
        #expect(try json(cleared) == #"{"agentId":"a1","conversationStyle":null,"serverId":"s1","signatureEmoji":null}"#)
    }

    @Test("Setting no colour sends null, which returns the Captain to its derived colour")
    func derivedColor() throws {
        #expect(try json(SetAgentColorInput(agentID: "a1", color: nil, serverID: "s1")) == #"{"agentId":"a1","color":null,"serverId":"s1"}"#)
    }

    @Test("A pending Machine change decodes what it waits for")
    func machineChange() throws {
        let machine = try ContractFixtures.decode(
            AgentMachine.self,
            #"{"agentId":"a1","computerId":"c1","change":{"computerId":"c2","fromLastSynced":false,"requestedAt":"2026-12-07T10:00:00.000Z","waitingFor":"turn"}}"#
        )
        #expect(machine.computerID == "c1")
        #expect(machine.change?.computerID == "c2")
        #expect(machine.change?.waitingFor == .turn)
    }

    private func json(_ value: some Encodable) throws -> String {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        return String(decoding: try encoder.encode(value), as: UTF8.self)
    }
}
