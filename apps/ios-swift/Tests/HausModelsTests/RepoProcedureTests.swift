@testable import HausModels
import XCTest

/// `repo.list` and `repo.branches`, as a new Task's repo and branch pickers read them.
final class RepoProcedureTests: XCTestCase {
    func testTheListReadsEachRepoByName() throws {
        let list = try ContractFixtures.decode(RepoList.self, #"""
        {"canManage":false,"github":{"status":"not-connected"},"repos":[
          {"devices":[],"githubAccess":{"status":"github-not-connected"},"repository":"acme/web"}
        ]}
        """#)
        XCTAssertEqual(list.repos.map(\.repository), ["acme/web"])
    }

    func testBranchesListTheDefaultFirstOnce() throws {
        let ready = try ContractFixtures.decode(RepoBranches.self, #"""
        {"status":"ready","defaultBranch":"main","branches":["release","main","next"],"truncated":false}
        """#)
        XCTAssertEqual(ready.names, ["main", "release", "next"])
        XCTAssertEqual(ready.defaultBranch, "main")

        let unavailable = try ContractFixtures.decode(RepoBranches.self, #"{"status":"unavailable"}"#)
        XCTAssertEqual(unavailable.names, [])
        XCTAssertNil(unavailable.defaultBranch)
    }

    func testBranchesAskByRepoAndServer() throws {
        let input = RepoBranchesInput(repository: "acme/web", serverID: "server_1")
        XCTAssertEqual(try ContractFixtures.encoded(input), try ContractFixtures.object(
            #"{"repository":"acme/web","serverId":"server_1"}"#
        ))
    }
}
