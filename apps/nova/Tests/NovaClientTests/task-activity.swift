import Foundation
import HausModels
import Testing
@testable import NovaClient

@Test func liveStepFollowsOnlyTheEngagedRunAndClearsAtSettlement() {
    var activity = ChatActivity(.init(chatID: "task-chat", serverID: "dev"))
    let now = Date(timeIntervalSinceReferenceDate: 100)
    func step(_ event: AgentActivityEvent) -> Bool { activity.step(event) }
    func label() -> String? { activity.steps.first { $0.runID == "run1" }?.label }

    #expect(!step(work(.readingFiles, run: "run1", at: now, position: 1)))
    activity.apply(engagement("run1", at: now, kind: .started), messages: [], now: now)

    #expect(!step(work(.readingFiles, run: "other", at: now, position: 1)))
    #expect(!step(work(.readingFiles, run: "run1", at: now, position: 1, server: "elsewhere")))
    #expect(step(work(.readingFiles, run: "run1", at: now, position: 1)))
    #expect(label() == "Reading files…")

    #expect(step(work(.runningCommand, run: "run1", at: now.addingTimeInterval(1), position: 2)))
    #expect(!step(work(.editingFiles, run: "run1", at: now, position: 1)))
    #expect(!step(work(.readingFiles, run: "run1", at: now.addingTimeInterval(2), position: 3, phase: .completed)))
    #expect(label() == "Running a command…")
    #expect(step(work(.runningCommand, run: "run1", at: now.addingTimeInterval(3), position: 4, phase: .completed)))
    #expect(label() == nil)

    activity.step(work(.thinking, run: "run1", at: now.addingTimeInterval(4), position: 5))
    activity.apply(engagement("run1", at: now.addingTimeInterval(5), kind: .ended(.settled)), messages: [], now: now)
    #expect(activity.steps.isEmpty)
}

@Test func snapshotDropsStepsForRunsNoLongerEngaged() {
    var activity = ChatActivity(.init(chatID: "task-chat", serverID: "dev"))
    let now = Date()
    activity.replace(.init(engagements: [.init(agentID: "first", chatID: "task-chat", runID: "run1", startedAt: now)]))
    activity.step(work(.browsing, run: "run1", at: now, position: 1))
    #expect(activity.steps.map(\.label) == ["Browsing…"])
    activity.replace(.init(engagements: []))
    #expect(activity.steps.isEmpty)
}

private func work(
    _ category: AgentActivityCategory, run: String, at time: Date, position: Int,
    phase: AgentActivityPhase = .started, server: String = "dev"
) -> AgentActivityEvent {
    .init(agentID: "first", category: category, id: "activity\(position)", occurredAt: time, phase: phase,
          position: position, producer: .computer, producerID: "computer", producerSequence: position,
          runID: run, serverID: server)
}

private func engagement(_ run: String, at time: Date, kind: ChatEngagementEvent.Kind) -> ChatEngagementEvent {
    ChatEngagementEvent(agentID: "first", chatID: "task-chat", emittedAt: time, runID: run, serverID: "dev", kind: kind)
}
