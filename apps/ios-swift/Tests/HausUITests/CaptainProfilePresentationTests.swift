import Foundation
import HausModels
import Testing
@testable import HausUI

@Suite("Captain profile sheet")
struct CaptainProfilePresentationTests {
    @Test("Color names the chosen preset, and a derived colour reads Automatic")
    func colorLabel() {
        #expect(profile(chosenColor: "#0d9488", resolvedColor: "#0d9488").colorLabel == "Teal")
        #expect(profile(chosenColor: nil, resolvedColor: "#0d9488").colorLabel == "Automatic")
    }

    @Test("Model reads the desired model and its reasoning effort")
    func modelLabel() {
        let configuration = SettingsAgentRuntimeConfiguration(
            desired: AgentRuntimeConfiguration(modelID: "opus", reasoningEffort: .high, runtimeID: "claude-code"),
            effective: nil,
            runtimes: [SettingsRuntime(id: "claude-code", label: "Claude Code", models: [SettingsRuntimeModel(id: "opus", label: "Opus 4")])],
            computerHealth: .healthy,
            status: .applied,
            canEdit: true
        )
        let agent = SettingsAgent(id: "a1", displayName: "Blippy", handle: "blippy", model: "opus", runtimeConfiguration: configuration)
        #expect(profile(agent: agent).modelLabel == "Opus 4 · \(AgentReasoningEffort.high.displayName)")
    }

    @Test("A Machine the Server no longer lists still has a row")
    func missingMachine() {
        let missing = profile(machineID: "gone").machine
        #expect(missing.id == "gone")
        #expect(missing.name == "Device unavailable")
        #expect(!missing.isOnline)
    }

    @Test("A pending move names its target and what it waits for")
    func pendingMove() throws {
        let change = try HausJSON.decoder().decode(
            AgentMachineChange.self,
            from: Data(#"{"computerId":"c2","fromLastSynced":false,"requestedAt":"2026-12-07T10:00:00.000Z","waitingFor":"machine"}"#.utf8)
        )
        let machines = [CaptainMachineChoice(id: "c2", name: "Mac mini", isOnline: true)]
        #expect(CaptainMachineCopy.pending(change, from: "MacBook", machines: machines) == "Moving to Mac mini when MacBook is back online.")
    }

    @Test("Changing machines from an offline one says edits stay behind")
    func offlineMoveCopy() {
        let from = CaptainMachineChoice(id: "c1", name: "MacBook", isOnline: false)
        #expect(CaptainMachineCopy.confirmation(agent: "Blippy", from: from, to: "Mac mini").hasPrefix("MacBook is offline."))
        let online = CaptainMachineChoice(id: "c1", name: "MacBook", isOnline: true)
        #expect(CaptainMachineCopy.confirmation(agent: "Blippy", from: online, to: "Mac mini").hasPrefix("Blippy will use Mac mini"))
    }

    private func profile(
        agent: SettingsAgent = SettingsFixtures.blippy,
        chosenColor: String? = nil,
        resolvedColor: String = "#0d9488",
        machineID: String = "c1"
    ) -> CaptainProfilePresentation {
        CaptainProfilePresentation(
            agent: agent,
            canEdit: true,
            chosenColor: chosenColor,
            resolvedColor: resolvedColor,
            home: nil,
            projects: [],
            machineID: machineID,
            machines: [CaptainMachineChoice(id: "c1", name: "MacBook", isOnline: true)],
            created: "Dec 7, 2026"
        )
    }
}
