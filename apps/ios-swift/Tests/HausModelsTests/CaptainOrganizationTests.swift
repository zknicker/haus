import Foundation
import Testing
@testable import HausModels

@Suite("Captain folders")
struct CaptainOrganizationTests {
    @Test("Folders decode the Server's shape")
    func decodes() throws {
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
    }

    @Test("Each procedure names its Server path")
    func procedurePaths() {
        #expect(CaptainOrganizationProcedures.moveCaptain.kind == .mutation)
        #expect(CaptainOrganizationProcedures.folders.path == "captainFolder.list")
        #expect(CaptainOrganizationProcedures.createFolder.path == "captainFolder.create")
        #expect(CaptainOrganizationProcedures.renameFolder.path == "captainFolder.rename")
        #expect(CaptainOrganizationProcedures.deleteFolder.path == "captainFolder.delete")
        #expect(CaptainOrganizationProcedures.moveCaptain.path == "captainFolder.move")
    }
}
