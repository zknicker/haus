import HausModels
import HausTransport
import Testing
@testable import HausAppModel

@MainActor
@Suite("Browser sites model")
struct BrowserSitesModelTests {
    private let scope = ServerScope(serverID: "srv_a")
    private let github = BrowserSite(domain: "github.com", computerID: "cmp_1")

    @Test("A write's answer beats a read that began before it")
    func aWriteBeatsAnOlderRead() throws {
        let model = BrowserSitesModel(client: AppModelFixtures.client, scope: scope)
        let older = try model.beginRead()
        model.settle([github], ticket: try scope.requireTicket())

        #expect(!model.land([], for: older))
        #expect(model.sites == [github])
    }

    @Test("A write that answers after a Server switch lands nothing")
    func aSwitchDropsTheAnswer() throws {
        let model = BrowserSitesModel(client: AppModelFixtures.client, scope: scope)
        let ticket = try scope.requireTicket()
        scope.activate("srv_b")
        model.reset()
        model.settle([github], ticket: ticket)

        #expect(model.sites == nil)
    }

    @Test("An entry that is no domain is refused before it is sent")
    func anInvalidDomainIsRefused() async {
        let model = BrowserSitesModel(client: AppModelFixtures.client, scope: scope)
        await #expect(throws: ServerRefusal(message: "Enter a domain like example.com.")) {
            try await model.add("github", computerID: "cmp_1")
        }
    }

    @Test("A refusal reads as it does on the web")
    func refusalsUseTheWebsWords() {
        #expect(message("BAD_REQUEST", "Invalid input") == "Enter a domain like example.com.")
        #expect(message("CONFLICT", "This rule changed. Review the current device.")
            == "This rule changed. Review the current device.")
        #expect(message("NOT_FOUND", "Device not found on this Server.") == "Couldn’t update site restrictions.")
        #expect(BrowserSitesModel.refusal(for: TRPCClientError.transport("offline")).message
            == "Couldn’t update site restrictions.")
    }

    private func message(_ code: String, _ message: String) -> String {
        BrowserSitesModel.refusal(for: TRPCError(message: message, data: .object(["code": .string(code)]))).message
    }
}
