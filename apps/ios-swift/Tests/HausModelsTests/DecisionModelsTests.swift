import Foundation
import Testing
@testable import HausModels

@Suite("Decision models")
struct DecisionModelsTests {
    private let base = """
    "addresseeUserId":"usr_zach","askerAgentId":"agt_blippy","chatId":"cht_shop",
    "createdAt":"2026-12-01T12:00:00.000Z","dueAt":null,"evidence":"Five best sellers qualify.",
    "id":"dcs_1234567890abcdef","messageId":"msg_decision","options":["Enroll all five","Top two only"],
    "question":"Join Etsy Cyber Specials?","recommendedIndex":0
    """

    @Test("A decision body decodes each status with exactly its facts")
    func decisionStatuses() throws {
        let open = try decodeBody(#"{"kind":"decision","decision":{\#(base),"status":"open"}}"#)
        #expect(open.decision?.status == .open)
        #expect(open.decision?.options == ["Enroll all five", "Top two only"])

        let answered = try decodeBody(#"""
        {"kind":"decision","decision":{\#(base),"status":"answered","answerMessageId":"msg_answer",
         "answerOptionIndex":null,"closedAt":"2026-12-01T13:00:00.000Z"}}
        """#)
        guard case let .answered(answerMessageID, optionIndex, _)? = answered.decision?.status else {
            Issue.record("expected an answered Decision")
            return
        }
        #expect(answerMessageID == "msg_answer")
        #expect(optionIndex == nil)

        let closed = try decodeBody(#"""
        {"kind":"decision","decision":{\#(base),"status":"closed","closeReason":"asker_retired",
         "closedAt":"2026-12-01T13:00:00.000Z"}}
        """#)
        guard case let .closed(reason, _)? = closed.decision?.status else {
            Issue.record("expected a closed Decision")
            return
        }
        #expect(reason == .askerRetired)
    }

    @Test("A decision body survives the launch snapshot's encode and decode")
    func decisionRoundTrips() throws {
        let body = try decodeBody(#"""
        {"kind":"decision","decision":{\#(base),"status":"withdrawn","closedAt":"2026-12-01T13:00:00.000Z"}}
        """#)
        let data = try HausJSON.encoder().encode(body)
        #expect(try HausJSON.decoder().decode(ChatMessageBody.self, from: data) == body)
    }

    @Test("A decision-reply body names its Decision and option")
    func decisionReply() throws {
        let reply = try decodeBody(#"{"kind":"decision-reply","reply":{"decisionId":"dcs_1","optionIndex":1,"outcome":"answered"}}"#)
        #expect(reply.decisionReply == DecisionReply(decisionID: "dcs_1", optionIndex: 1))
        let free = try decodeBody(#"{"kind":"decision-reply","reply":{"decisionId":"dcs_1","optionIndex":null,"outcome":"answered"}}"#)
        #expect(free.decisionReply?.optionIndex == nil)
    }

    @Test("A kind or a status this build cannot read renders as the Message's text")
    func unreadableBodiesDegrade() throws {
        #expect(try decodeBody(#"{"kind":"poll","poll":{}}"#) == .unsupported("poll"))
        #expect(try decodeBody(#"{"kind":"decision","decision":{\#(base),"status":"snoozed"}}"#) == .unsupported("decision"))
        #expect(try decodeBody(#"{"kind":"decision-reply","reply":{}}"#) == .unsupported("decision-reply"))
    }

    @Test("decision.listOpen decodes the Decision, its Message, and its source")
    func openDecisionList() throws {
        let json = """
        [{"decision":{\(base),"status":"open"},
          "message":{"attachments":[],"channelPosts":[],"author":{"kind":"agent","agentId":"agt_blippy"},
           "body":{"kind":"decision","decision":{\(base),"status":"open"}},
           "chatId":"cht_shop","content":"@zach Join Etsy Cyber Specials?","createdAt":"2026-12-01T12:00:00Z",
           "id":"msg_decision","nonce":"n-1","sequence":7,"serverId":"srv_1"},
          "source":{"kind":"task","chatId":"cht_task","name":"Fix checkout","taskShortId":"k3mq7xta"}}]
        """
        let list = try HausJSON.decoder().decode([OpenDecision].self, from: Data(json.utf8))
        #expect(list.map(\.id) == ["dcs_1234567890abcdef"])
        #expect(list.first?.source == .task(chatID: "cht_task", name: "Fix checkout", taskShortID: "k3mq7xta"))
        #expect(list.first?.message.body?.decision?.id == "dcs_1234567890abcdef")
    }

    @Test("An answer encodes as one option or free text")
    func answerEncodes() throws {
        let option = DecisionAnswerInput(serverID: "srv_1", decisionID: "dcs_1", nonce: "n", answer: .option(2))
        let text = DecisionAnswerInput(serverID: "srv_1", decisionID: "dcs_1", nonce: "n", answer: .text("Ask Tiny"))
        #expect(try json(option).contains(#""answer":{"kind":"option","optionIndex":2}"#))
        #expect(try json(text).contains(#""answer":{"kind":"text","text":"Ask Tiny"}"#))
    }

    @Test("decision.onChanged reads the card again and names the addressee for the Inbox")
    func changedEventEffects() throws {
        let event = try HausJSON.decoder().decode(DecisionChangedEvent.self, from: Data("""
        {"serverId":"srv_1","chatId":"cht_shop","messageId":"msg_decision","decisionId":"dcs_1",
         "addresseeUserId":"usr_zach","change":"closed"}
        """.utf8))
        let effects = ChatRealtimeEffects([.decisionChanged(event)], serverID: "srv_1")
        #expect(effects.entityRefreshes == [EntityRefresh(chatID: "cht_shop", messageID: "msg_decision")])
        #expect(effects.decisionAddresseeIDs == ["usr_zach"])
        #expect(RealtimeStream.decisionChanged.ownedProjections == [.openTranscripts, .openDecisions])
    }

    @Test("A due time reads as a label, and past due once it has gone by")
    func dueLabels() throws {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = try #require(TimeZone(identifier: "UTC"))
        let now = try #require(calendar.date(from: DateComponents(year: 2026, month: 12, day: 1, hour: 10)))
        func due(hours: Double) -> DecisionDue? {
            DecisionDue(dueAt: now.addingTimeInterval(hours * 3600), now: now, calendar: calendar)
        }
        #expect(DecisionDue(dueAt: nil, now: now) == nil)
        #expect(due(hours: -1) == DecisionDue("Past due", isPast: true))
        #expect(due(hours: 2)?.label == "Due today")
        #expect(due(hours: 12)?.label == "Due tonight")
        #expect(due(hours: 24)?.label == "Due tomorrow")
    }

    private func decodeBody(_ json: String) throws -> ChatMessageBody {
        try HausJSON.decoder().decode(ChatMessageBody.self, from: Data(json.utf8))
    }

    private func json(_ value: some Encodable) throws -> String {
        let encoder = JSONEncoder()
        encoder.outputFormatting = .sortedKeys
        return String(decoding: try encoder.encode(value), as: UTF8.self)
    }
}
