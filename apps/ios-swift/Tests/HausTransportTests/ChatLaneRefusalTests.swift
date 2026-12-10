import Foundation
import HausModels
import Testing
@testable import HausTransport

/// A send refused for leaving its Project's lane (ADR 0067) carries the
/// refusal code under `data.chatLane`, beside tRPC's own code.
struct ChatLaneRefusalTests {
    @Test func readsTheLaneRefusalFromTheErrorData() throws {
        let data = try JSONDecoder().decode(
            JSONValue.self,
            from: Data(#"{"code":"FORBIDDEN","httpStatus":403,"path":"chat.send","chatLane":{"code":"MENTION_OUTSIDE_PROJECT"}}"#.utf8)
        )
        let error = TRPCError(message: "@tiny works in #ops", code: -32003, data: data, httpStatus: 403, path: "chat.send")

        #expect(error.chatLaneRefusalCode == "MENTION_OUTSIDE_PROJECT")
        #expect(error.domainCode == "FORBIDDEN")
    }

    @Test func anOrdinaryRefusalHasNoLaneCode() throws {
        let data = try JSONDecoder().decode(JSONValue.self, from: Data(#"{"code":"FORBIDDEN"}"#.utf8))

        #expect(TRPCError(message: "No", data: data).chatLaneRefusalCode == nil)
        #expect(TRPCError(message: "No").chatLaneRefusalCode == nil)
    }
}
