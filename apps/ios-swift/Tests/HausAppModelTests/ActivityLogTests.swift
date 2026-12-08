import Foundation
import HausModels
import Testing
@testable import HausAppModel

struct ActivityLogTests {
    @Test func turnsGroupUnderTheDayEachStartedNewestDayAndTurnFirst() throws {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = try #require(TimeZone(identifier: "UTC"))
        let turns = try page("""
        [\(turn("run_a", startedAt: "2027-01-14T23:10:00.000Z")),
         \(turn("run_b", startedAt: "2027-01-15T08:00:00.000Z")),
         \(turn("run_c", startedAt: "2027-01-15T09:30:00.000Z"))]
        """)

        let days = ActivityLogDays.days(turns, calendar: calendar)

        #expect(days.map { $0.turns.map(\.runID) } == [["run_c", "run_b"], ["run_a"]])
    }

    @Test func aPageCarriesTheServersCursorAsItWroteIt() throws {
        let page = try HausJSON.decoder().decode(ServerTurnsPage.self, from: Data("""
        {"nextBefore":{"runId":"run_a","startedAt":"2027-01-14T23:10:00.123456Z"},"turns":[]}
        """.utf8))

        #expect(page.nextBefore == ServerTurnsCursor(runID: "run_a", startedAt: "2027-01-14T23:10:00.123456Z"))
        let encoded = try JSONEncoder().encode(ServerTurnsInput(before: page.nextBefore, serverID: "srv"))
        let object = try #require(try JSONSerialization.jsonObject(with: encoded) as? [String: Any])
        #expect(object["serverId"] as? String == "srv")
        #expect((object["before"] as? [String: String])?["startedAt"] == "2027-01-14T23:10:00.123456Z")
    }

    @Test func aMemoryTidyTurnDecodesSoItsPageStillLands() throws {
        let turns = try page("""
        [\(turn("run_a", startedAt: "2027-01-15T08:00:00.000Z", trigger: #"{"kind":"memory_tidy","summary":null}"#))]
        """)

        #expect(turns.first?.trigger == .memoryTidy(summary: nil))
    }

    private func turn(_ runID: String, startedAt: String, trigger: String = "null") -> String {
        """
        {"activity":{"operations":[]},"agentId":"agent_blippy","endedAt":"\(startedAt)","failureKind":null,
         "messageCount":1,"outputProduced":true,"runId":"\(runID)","startedAt":"\(startedAt)",
         "status":"completed","summary":null,"trigger":\(trigger)}
        """
    }

    private func page(_ json: String) throws -> [AgentTurn] {
        try HausJSON.decoder().decode([AgentTurn].self, from: Data(json.utf8))
    }
}
