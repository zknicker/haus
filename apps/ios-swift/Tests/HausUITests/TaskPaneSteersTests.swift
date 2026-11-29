import Foundation
@testable import HausUI
import Testing

struct TaskPaneSteersTests {
    private let zach = MessageAuthorPresentation(id: "usr_zach", name: "Zach", avatarURL: nil)

    @Test func onlyTheMessagesAfterTheAgentsLastAreUnanswered() {
        let steers = TaskPaneSteers.unanswered(
            [message("m1", agent: false, at: 1), message("m2", agent: true, at: 2), message("m3", agent: false, at: 3)],
            status: .failed
        )
        #expect(steers.map(\.id) == ["m3"])
        #expect(steers.map(\.state) == [.queued])
    }

    @Test func aWorkingTaskTakesTheSteerAndASendInFlightSaysSo() {
        let steers = TaskPaneSteers.unanswered(
            [message("m1", agent: false, at: 1), message("n1", agent: false, at: 2, sending: true)],
            status: .working
        )
        #expect(steers.map(\.state) == [.steering, .sending])
    }

    @Test func aReplyFromTheAgentClearsTheSteers() {
        let steers = TaskPaneSteers.unanswered(
            [message("m1", agent: false, at: 1), message("m2", agent: true, at: 2)],
            status: .idle
        )
        #expect(steers.isEmpty)
    }

    @Test func aTurnThatStartedAfterASteerTookItUpEvenIfItFailed() {
        let steers = TaskPaneSteers.unanswered(
            [message("m1", agent: false, at: 1), message("m2", agent: false, at: 5), message("n1", agent: false, at: 2, sending: true)],
            status: .failed
        )
        let pending = TaskPaneSteers.pending(steers, lastTurnStart: Date(timeIntervalSince1970: 3))
        #expect(pending.map(\.id) == ["n1", "m2"])
        #expect(TaskPaneSteers.pending(steers, lastTurnStart: nil).count == 3)
    }

    @Test func theSteerReadsAsOneLine() {
        let steers = TaskPaneSteers.unanswered([message("m1", agent: false, at: 1, content: "Retry\n\n**now**")], status: nil)
        #expect(steers.map(\.text) == ["Retry now"])
    }

    private func message(_ id: String, agent: Bool, at seconds: TimeInterval, sending: Bool = false, content: String = "Retry now") -> TaskPaneMessage {
        TaskPaneMessage(
            id: id,
            author: agent ? nil : zach,
            isAgent: agent,
            content: content,
            createdAt: Date(timeIntervalSince1970: seconds),
            isSending: sending
        )
    }
}
