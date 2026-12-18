import Foundation
import HausModels
import Testing
@testable import NovaClient

@Test func engagementOnlyAcceptsItsOwnChatAndKeepsEachAgentOnce() {
    var activity = ChatActivity(.init(chatID: "all", serverID: "dev"))
    let now = Date()
    let wrongChat = event("first", run: "run1", chat: "other", at: now, kind: .started)
    let first = event("first", run: "run1", at: now, kind: .started)
    let second = event("second", run: "run2", at: now, kind: .started)
    let replacement = event("first", run: "run3", at: now, kind: .started)
    activity.apply(wrongChat, messages: [], now: now)
    #expect(activity.agentIDs.isEmpty)
    activity.apply(first, messages: [], now: now)
    activity.apply(first, messages: [], now: now)
    #expect(activity.active.count == 1)
    activity.apply(second, messages: [], now: now)
    activity.apply(replacement, messages: [], now: now)
    #expect(activity.agentIDs == ["first", "second"])

    let endedOld = event("first", run: "run1", at: now, kind: .ended(.settled))
    activity.apply(endedOld, messages: [], now: now)
    #expect(activity.agentIDs == ["first", "second"])
    let endedCurrent = event("first", run: "run3", at: now, kind: .ended(.interrupted))
    activity.apply(endedCurrent, messages: [], now: now)
    #expect(activity.agentIDs == ["second"])
}

@Test func snapshotRecoversTheActiveAgentAndReplyHoldDoesNotShiftItsPlace() {
    var activity = ChatActivity(.init(chatID: "all", serverID: "dev"))
    let now = Date()
    let first = ChatEngagement(agentID: "first", chatID: "all", runID: "run1", startedAt: now)
    let second = ChatEngagement(agentID: "second", chatID: "all", runID: "run2", startedAt: now)
    #expect(!activity.hasSnapshot)
    activity.replace(ChatEngagements(engagements: [first, second]))
    #expect(activity.hasSnapshot)
    let done = event("first", run: "run1", at: now, kind: .ended(.sent))
    activity.apply(done, messages: [], now: now)
    #expect(activity.agentIDs == ["first", "second"])
    activity.release(messages: [], now: now.addingTimeInterval(1))
    #expect(activity.agentIDs == ["first", "second"])
    activity.release(messages: [], now: now.addingTimeInterval(ChatTypingHold.replyHold))
    #expect(activity.agentIDs == ["second"])
    activity.replace(ChatEngagements(engagements: []))
    #expect(activity.agentIDs.isEmpty)
}

@Test func retrySnapshotKeepsLiveChangesThatArriveBeforeTheReadReturns() {
    var activity = ChatActivity(.init(chatID: "all", serverID: "dev"))
    let now = Date()
    let previous = ChatEngagement(agentID: "first", chatID: "all", runID: "old", startedAt: now)
    activity.replace(.init(engagements: [previous]))
    #expect(activity.takeFaces() == [.thinking])

    activity.beginSnapshot()
    activity.cancelSnapshot()
    activity.beginSnapshot()
    activity.apply(event("first", run: "old", at: now, kind: .ended(.interrupted)), messages: [], now: now)
    activity.apply(event("second", run: "new", at: now, kind: .started), messages: [], now: now)
    activity.replace(.init(engagements: [previous]))
    #expect(activity.agentIDs == ["second"])
    #expect(activity.takeFaces() == [.thinking])

    activity.beginSnapshot()
    activity.apply(event("second", run: "new", at: now.addingTimeInterval(-1), kind: .ended(.interrupted)),
                   messages: [], now: now)
    activity.replace(.init(engagements: [.init(agentID: "second", chatID: "all", runID: "new", startedAt: now)]))
    #expect(activity.agentIDs == ["second"])
    #expect(activity.takeFaces().isEmpty)
}

@Test func finalReplyReleasesOneFaceWhenThatReplyReachesTheTranscript() throws {
    var activity = ChatActivity(.init(chatID: "all", serverID: "dev"))
    let now = Date(timeIntervalSinceReferenceDate: 100)
    activity.apply(event("first", run: "run1", at: now, kind: .started), messages: [], now: now)
    #expect(activity.takeFaces() == [.thinking])
    let interim = try agentMessage("interim", time: 95)
    let reply = try agentMessage("answer", time: 100)
    activity.apply(event("first", run: "run1", at: now, kind: .ended(.sent)), messages: [interim], now: now)
    #expect(activity.agentIDs == ["first"])
    #expect(activity.takeFaces().isEmpty)
    activity.release(messages: [interim, reply], now: now.addingTimeInterval(0.2))
    #expect(activity.agentIDs.isEmpty)
    #expect(activity.takeFaces() == [.reply])
    activity.release(messages: [interim, reply], now: now.addingTimeInterval(3))
    #expect(activity.takeFaces().isEmpty)
}

@Test func workFacesOnlyFollowTheAgentRunEngagedInThisChat() {
    var activity = ChatActivity(.init(chatID: "all", serverID: "dev"))
    let now = Date()
    activity.apply(event("first", run: "run1", at: now, kind: .started), messages: [], now: now)
    func work(_ category: AgentActivityCategory, run: String, phase: AgentActivityPhase = .started) -> AgentActivityEvent {
        .init(agentID: "first", category: category, id: "activity", occurredAt: now, phase: phase,
              position: 1, producer: .computer, producerID: "computer", producerSequence: 1, runID: run, serverID: "dev")
    }
    let unrelated = activity.work(work(.readingFiles, run: "run2"))
    let duplicateThinking = activity.work(work(.thinking, run: "run1"))
    let actualReading = activity.work(work(.readingFiles, run: "run1"))
    let actualFailure = activity.work(work(.runningCommand, run: "run1", phase: .failed))
    #expect(!unrelated && !duplicateThinking)
    #expect(actualReading && actualFailure)
    #expect(activity.takeFaces() == [.thinking, .reading, .failed])
}

private func agentMessage(_ id: String, time: Int) throws -> ChatMessage {
    let wire = """
        {"attachments":[],"author":{"kind":"agent","agentId":"first"},"chatId":"all","content":"Reply",
        "createdAt":\(time),"id":"\(id)","nonce":"\(id)","sequence":1,"serverId":"dev","runId":"run1"}
        """
    return try JSONDecoder().decode(ChatMessage.self, from: Data(wire.utf8))
}

private func event(_ agent: String, run: String, chat: String = "all", at: Date, kind: ChatEngagementEvent.Kind)
    -> ChatEngagementEvent
{
    ChatEngagementEvent(agentID: agent, chatID: chat, emittedAt: at, runID: run, serverID: "dev", kind: kind)
}
