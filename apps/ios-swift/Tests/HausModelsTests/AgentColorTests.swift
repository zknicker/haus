import Foundation
import HausModels
import Testing

/// The phone resolves an Agent's colour exactly as the App does
/// (`apps/website/src/features/agents/agent-color.ts`). The expected values
/// are that function's outputs for these ids.
@Suite("Agent colour")
struct AgentColorTests {
    @Test(
        "A derived colour matches the App's for the same id",
        arguments: [
            ("agt_blippy", "#64748b"),
            ("agt_tiny", "#16a34a"),
            ("agt_0", "#ea580c"),
            ("agt_1", "#b8860b"),
            ("agt_42", "#b8860b"),
            ("agent_01HZXQ8Y3V", "#64748b"),
            ("é-agent", "#a855f7"),
            ("👻ghost", "#0284c7"),
        ]
    )
    func derivedParity(id: String, hex: String) {
        #expect(derivedAgentColor(id: id) == hex)
    }

    @Test func confirmOnlyRealRenames() {
        func edit(_ name: String, _ handle: String) -> CaptainRename {
            CaptainRename(previousName: "Beacon", previousHandle: "beacon", name: name, handle: handle)
        }
        #expect(!edit(" Beacon ", "@BEACON").changed)
        #expect(edit("Rally", "beacon").changed)
        #expect(edit("Rally", "beacon").handleChange == nil)
        #expect(edit("Beacon", "rally").message.contains("will announce the change in its Captain chat."))
        #expect(!edit("Rally", "all").valid)
        #expect(!edit("Rally", "a/b").valid)
        #expect(edit("Rally", "@rally").valid)
    }

    @Test("The chosen colour wins, then the avatar colour, then the id hash")
    func resolutionOrder() {
        #expect(resolveAgentColor(color: "#ea580c", avatarColor: "#0d9488", id: "agt_blippy") == "#ea580c")
        #expect(resolveAgentColor(color: nil, avatarColor: "#0d9488", id: "agt_blippy") == "#0d9488")
        #expect(resolveAgentColor(color: nil, avatarColor: nil, id: "agt_blippy") == derivedAgentColor(id: "agt_blippy"))
    }

    @Test("Custom RGB overrides the palette and malformed colors fall through")
    func customColor() {
        #expect(resolveAgentColor(color: "#ABC123", avatarColor: "#0D9488", id: "agt_blippy") == "#abc123")
        #expect(resolveAgentColor(color: "#zzzzzz", avatarColor: "#0D9488", id: "agt_blippy") == "#0d9488")
    }

    @Test("Every preset is reachable from some id")
    func everyPresetReachable() {
        let reached = Set((0..<200).map { derivedAgentColor(id: "agt_\($0)") })
        #expect(reached == Set(agentColorPresets.map(\.hex)))
        #expect(agentColorPresets.count == 11)
    }

    @Test("An Agent decodes its colour fields, and a Server without them reads as derived")
    func decodesColorFields() throws {
        let colored = try decode(##""color": "#ea580c", "avatarColor": "#0d9488","##)
        #expect(colored.color == "#ea580c")
        #expect(colored.avatarColor == "#0d9488")
        #expect(colored.resolvedColor == "#ea580c")

        let plain = try decode("")
        #expect(plain.color == nil)
        #expect(plain.resolvedColor == derivedAgentColor(id: "agent_1"))
    }

    private func decode(_ fields: String) throws -> AgentSummary {
        let json = """
        {
          \(fields)
          "availability": "idle", "avatarUrl": null, "computerId": "computer_1",
          "createdAt": "2026-08-15T14:00:00Z", "createdByUserId": null, "description": null,
          "desiredModelId": "model_1", "desiredRuntimeId": "runtime_1", "displayName": "Cove",
          "effectiveModelId": null, "effectiveReportedAt": null, "effectiveRuntimeId": null,
          "handle": "cove", "id": "agent_1", "missingResources": [], "serverId": "server_1", "status": "applied"
        }
        """
        return try HausJSON.decoder().decode(AgentSummary.self, from: Data(json.utf8))
    }
}
