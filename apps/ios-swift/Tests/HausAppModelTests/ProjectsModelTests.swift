import Foundation
import HausModels
import Testing
@testable import HausAppModel

@MainActor
@Suite("Projects")
struct ProjectsModelTests {
    private let scope = ServerScope(serverID: "srv_a")

    @Test("Projects stay unknown until read, an older read never replaces a newer one, and a switch drops both")
    func projectsReadOrdering() throws {
        let projects = ProjectsModel(client: AppModelFixtures.client, scope: scope)
        #expect(projects.projects == nil)
        #expect(projects.activeProjects == nil)

        let older = try projects.beginRead()
        let newer = try projects.beginRead()
        #expect(projects.landProjects([project("retired", archived: true), project("product")], for: newer))
        #expect(!projects.landProjects([], for: older))
        #expect(projects.project(id: "product")?.id == "product")

        let stale = try projects.beginRead()
        scope.activate("srv_b")
        projects.reset()
        #expect(!projects.landProjects([project("ops")], for: stale))
        #expect(projects.projects == nil)
    }

    @Test("Work starts only in a Project that is not archived")
    func activeProjects() throws {
        let projects = ProjectsModel(client: AppModelFixtures.client, scope: scope)
        try projects.landProjects([project("retired", archived: true), project("product")], for: projects.beginRead())

        #expect(projects.activeProjects?.map(\.id) == ["product"])
        #expect(projects.project(id: "retired") != nil)
    }

    private func project(_ id: String, archived: Bool = false) -> Project {
        let archivedAt = archived ? #""2026-11-04T00:00:00Z""# : "null"
        let json = """
            {"archivedAt":\(archivedAt),"color":null,"defaultMachine":null,"description":null,"homeAgentIds":[],
             "icon":null,"id":"\(id)","key":"SEC","keyEditable":true,"name":"sec","serverId":"srv_a",
             "taskKeyId":"key_\(id)"}
            """
        do {
            return try HausJSON.decoder().decode(Project.self, from: Data(json.utf8))
        } catch {
            preconditionFailure("Invalid fixture: \(error)")
        }
    }
}
