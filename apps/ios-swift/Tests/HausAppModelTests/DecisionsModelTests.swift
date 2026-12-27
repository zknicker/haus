import Foundation
import HausModels
import Testing
@testable import HausAppModel

@MainActor
@Suite("Decisions model")
struct DecisionsModelTests {
    private let scope = ServerScope(serverID: "srv_a")

    private func model() -> DecisionsModel {
        DecisionsModel(client: AppModelFixtures.client, scope: scope)
    }

    @Test("The open Decisions stay unknown until read, and a change is reported")
    func landsAndReports() throws {
        let decisions = model()
        var changes = 0
        decisions.onOpenChange = { changes += 1 }
        #expect(decisions.open == nil)

        let read = try decisions.beginRead()
        #expect(decisions.land([open("dcs_1"), open("dcs_2")], for: read))
        #expect(decisions.open?.map(\.id) == ["dcs_1", "dcs_2"])
        #expect(decisions.decision(messageID: "msg_dcs_2")?.id == "dcs_2")
        #expect(changes == 1)
    }

    @Test("An answer closes the Decision at once, and no older read brings it back")
    func answerIsOneAndDone() throws {
        let decisions = model()
        let read = try decisions.beginRead()
        decisions.land([open("dcs_1"), open("dcs_2")], for: read)
        let inFlight = try decisions.beginRead()

        let ticket = try decisions.beginAnswer("dcs_1")
        #expect(decisions.answering == ["dcs_1"])
        #expect(decisions.landAnswer("dcs_1", ticket: ticket))

        #expect(decisions.open?.map(\.id) == ["dcs_2"])
        #expect(decisions.lastSent == SentDecisionAnswer(decisionID: "dcs_1", askerAgentID: "agt_blippy"))
        #expect(!decisions.land([open("dcs_1"), open("dcs_2")], for: inFlight))
        #expect(decisions.open?.map(\.id) == ["dcs_2"])
    }

    @Test("A settled answer lands before its reload, and a failed reload keeps it")
    func settleLandsBeforeReload() async throws {
        let decisions = model()
        let read = try decisions.beginRead()
        decisions.land([open("dcs_1"), open("dcs_2")], for: read)
        let inFlight = try decisions.beginRead()
        let ticket = try decisions.beginAnswer("dcs_1")

        let reload = decisions.settleAnswer("dcs_1", outcome: .answered, ticket: ticket)
        #expect(decisions.open?.map(\.id) == ["dcs_2"])
        #expect(decisions.next(after: "dcs_1")?.id == "dcs_2")
        #expect(decisions.lastSent == SentDecisionAnswer(decisionID: "dcs_1", askerAgentID: "agt_blippy"))

        await reload.value
        #expect(!decisions.land([open("dcs_1"), open("dcs_2")], for: inFlight))
        #expect(decisions.open?.map(\.id) == ["dcs_2"])
        #expect(decisions.lastSent?.decisionID == "dcs_1")
    }

    @Test("An answer someone else closed first leaves without a Sent banner")
    func settleAlreadyClosed() async throws {
        let decisions = model()
        let read = try decisions.beginRead()
        decisions.land([open("dcs_1"), open("dcs_2")], for: read)
        let ticket = try decisions.beginAnswer("dcs_1")

        let reload = decisions.settleAnswer("dcs_1", outcome: .alreadyClosed, ticket: ticket)
        #expect(decisions.open?.map(\.id) == ["dcs_2"])
        #expect(decisions.lastSent == nil)
        await reload.value
    }

    @Test("The next Decision is the one after, or the first left")
    func nextAfter() throws {
        let decisions = model()
        let read = try decisions.beginRead()
        decisions.land([open("dcs_1"), open("dcs_2"), open("dcs_3")], for: read)

        #expect(decisions.next(after: "dcs_1")?.id == "dcs_2")
        #expect(decisions.next(after: "dcs_3")?.id == "dcs_1")
        #expect(decisions.next(after: "dcs_gone")?.id == "dcs_1")
    }

    @Test("An answer that lands after a Server switch writes nothing, and reset forgets the list")
    func staleAnswerDropped() throws {
        let decisions = model()
        let read = try decisions.beginRead()
        decisions.land([open("dcs_1")], for: read)
        let ticket = try decisions.beginAnswer("dcs_1")

        scope.activate("srv_b")
        #expect(!decisions.landAnswer("dcs_1", ticket: ticket))
        #expect(!decisions.land([open("dcs_9")], for: read))

        decisions.reset()
        #expect(decisions.open == nil)
        #expect(decisions.answering.isEmpty)
        #expect(decisions.lastSent == nil)
    }

    private func open(_ id: String) -> OpenDecision {
        let decision = """
        {"addresseeUserId":"usr_zach","askerAgentId":"agt_blippy","chatId":"cht_shop",
         "createdAt":"2026-12-01T12:00:00.000Z","dueAt":null,"evidence":"Evidence.","id":"\(id)",
         "messageId":"msg_\(id)","options":["Yes","No"],"question":"Ship it?","recommendedIndex":0,"status":"open"}
        """
        let json = """
        {"decision":\(decision),
         "message":{"attachments":[],"channelPosts":[],"author":{"kind":"agent","agentId":"agt_blippy"},
          "body":{"kind":"decision","decision":\(decision)},"chatId":"cht_shop","content":"@zach Ship it?",
          "createdAt":"2026-12-01T12:00:00Z","id":"msg_\(id)","nonce":"n-\(id)","sequence":1,"serverId":"srv_a"},
         "source":{"kind":"channel","chatId":"cht_shop","name":"shop"}}
        """
        do {
            return try HausJSON.decoder().decode(OpenDecision.self, from: Data(json.utf8))
        } catch {
            preconditionFailure("Fixture Decision \(id) did not decode: \(error)")
        }
    }
}
