import HausModels
import Testing
@testable import NovaClient

@MainActor @Test func onlyIdenticalTaskRetriesReuseTheRequest() throws {
    func request(_ prompt: String, _ machine: String, retry: TaskStartInput? = nil) throws -> TaskStartInput {
        let result = Home.request(retrying: retry) { id in
            TaskStartInput(
                computerID: machine, model: "sol", projectID: "planning", prompt: prompt,
                requestID: id, serverID: "dev")
        }
        return try #require(result)
    }

    let first = try request("Review", "mac")
    #expect(try request(" Review ", "mac", retry: first) == first)
    #expect(try request("Revise", "mac", retry: first).requestID != first.requestID)
    #expect(try request("Review", "studio", retry: first).requestID != first.requestID)
}
