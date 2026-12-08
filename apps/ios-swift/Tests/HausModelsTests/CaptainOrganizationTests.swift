import Foundation
import Testing
@testable import HausModels

@Suite("Captain pins and folders")
struct CaptainOrganizationTests {
    @Test("Every Captain is pinned until unpinned, and a write moves only its own Captain")
    func pins() {
        let pins = AgentPins(unpinnedAgentIDs: ["a2"])
        #expect(pins.isPinned("a1"))
        #expect(!pins.isPinned("a2"))
        #expect(pins.setting("a1", pinned: false).unpinnedAgentIDs == ["a2", "a1"])
        #expect(pins.setting("a2", pinned: true).unpinnedAgentIDs.isEmpty)
        #expect(pins.setting("a2", pinned: false) == pins)
    }

    @Test("Pins and folders decode the Server's shapes")
    func decodes() throws {
        let pins = try ContractFixtures.decode(AgentPins.self, #"{"unpinnedAgentIds":["a1"]}"#)
        #expect(pins == AgentPins(unpinnedAgentIDs: ["a1"]))
        let folders = try ContractFixtures.decode(
            CaptainFolders.self,
            #"{"folders":[{"agentIds":["a1","a2"],"id":"f1","name":"Ops"},{"agentIds":[],"id":"f2","name":"Later"}]}"#
        )
        #expect(folders.folders.map(\.name) == ["Ops", "Later"])
        #expect(folders.folder(of: "a2")?.id == "f1")
        #expect(folders.folder(of: "a3") == nil)
    }

    @Test("Moving out of a folder sends an explicit null; creating without a Captain sends none")
    func encodesInputs() throws {
        let move = try ContractFixtures.encoded(MoveCaptainInput(agentID: "a1", folderID: nil, serverID: "s1"))
        #expect(move["folderId"] is NSNull)
        #expect(move["agentId"] as? String == "a1")
        let create = try ContractFixtures.encoded(CreateCaptainFolderInput(agentID: nil, name: "Ops", serverID: "s1"))
        #expect(create["agentId"] == nil)
        #expect(create["name"] as? String == "Ops")
        let pin = try ContractFixtures.encoded(SetAgentPinnedInput(agentID: "a1", pinned: false, serverID: "s1"))
        #expect(pin["pinned"] as? Bool == false)
    }

    @Test("Each procedure names its Server path")
    func procedurePaths() {
        #expect(CaptainOrganizationProcedures.pins.path == "agent.pins")
        #expect(CaptainOrganizationProcedures.setPinned.path == "agent.setPinned")
        #expect(CaptainOrganizationProcedures.setPinned.kind == .mutation)
        #expect(CaptainOrganizationProcedures.folders.path == "captainFolder.list")
        #expect(CaptainOrganizationProcedures.createFolder.path == "captainFolder.create")
        #expect(CaptainOrganizationProcedures.renameFolder.path == "captainFolder.rename")
        #expect(CaptainOrganizationProcedures.deleteFolder.path == "captainFolder.delete")
        #expect(CaptainOrganizationProcedures.moveCaptain.path == "captainFolder.move")
    }
}
