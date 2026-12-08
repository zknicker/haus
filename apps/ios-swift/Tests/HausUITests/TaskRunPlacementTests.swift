import Foundation
@testable import HausModels
@testable import HausUI
import Testing

/// Where a Task chat hangs each run's steps, ported from desktop's
/// `task-run-placement.test.ts`, and what each run's fold line says.
struct TaskRunPlacementTests {
    @Test func aRunSitsAboveTheMessageItWrote() {
        let ask = message("m1", by: person, at: 0)
        let answer = message("m2", by: agent, at: 60, runID: "run-1")
        let placement = TaskRunPlacement(messages: [ask, answer], runs: [settled("run-1", at: 10)], hasOlderHistory: false)

        #expect(placement.anchored["m2"]?.runID == "run-1")
        #expect(placement.beforeMessage.isEmpty)
        #expect(placement.trailing.isEmpty)
        #expect(placement.outlineRunIDs == ["run-1"])
    }

    @Test func aSilentRunSitsBeforeTheNextMessageAndALateOneTrails() {
        let ask = message("m1", by: person, at: 0)
        let later = message("m2", by: person, at: 600)
        let runs = [settled("quiet", at: 30), settled("late", at: 900)]
        let placement = TaskRunPlacement(messages: [ask, later], runs: runs, hasOlderHistory: false)

        #expect(placement.beforeMessage["m2"]?.map(\.runID) == ["quiet"])
        #expect(placement.trailing.map(\.runID) == ["late"])
    }

    @Test func aLiveRunWaitsAtTheEndUntilItWrites() {
        let ask = message("m1", by: person, at: 0)
        let live = TaskRun(runID: "live", phase: .running, startedAt: nil, endedAt: nil)
        let placement = TaskRunPlacement(messages: [ask], runs: [live], hasOlderHistory: false)

        #expect(placement.trailing.map(\.runID) == ["live"])
        #expect(placement.outlineRunIDs.isEmpty)
    }

    @Test func runsOlderThanTheLoadedPageWaitForItsHistory() {
        let first = message("m1", by: person, at: 600)
        let placement = TaskRunPlacement(messages: [first], runs: [settled("old", at: 0)], hasOlderHistory: true)

        #expect(placement == .empty)
    }

    @Test func theLiveRunAndTheOneSettlingJoinTheTurns() {
        let runs = TaskRun.merged(turns: [], liveRunID: "live", settlingRunID: "settling")

        #expect(runs.map(\.runID) == ["settling", "live"])
        #expect(runs.allSatisfy { $0.phase == .running })
    }

    @Test func theFoldLineReadsLikeDesktop() {
        #expect(TaskRunSummary(phase: .completed, stepCount: 6, duration: "1m 4s").text == "Worked for 1m 4s · 6 steps")
        #expect(TaskRunSummary(phase: .running, stepCount: 4, duration: nil).text == "Working · 4 steps")
        #expect(TaskRunSummary(phase: .running, stepCount: 0, duration: nil).text == "Working")
        #expect(TaskRunSummary(phase: .interrupted, stepCount: 2, duration: "9s").text == "Stopped after 2 steps · 9s")
        #expect(TaskRunSummary(phase: .failed(reason: nil), stepCount: 3, duration: nil, failedStep: "Ran tests").text == "Failed at Ran tests · 3 steps")
        #expect(TaskRunSummary(phase: .failed(reason: "Timed out"), stepCount: 1, duration: nil).text == "Failed · Timed out · 1 step")
        #expect(TaskRunSummary(phase: .completed, stepCount: 0, duration: "2s").isEmpty)
    }

    @Test func aRunWithNoOutlineReadsItsTurnsSpan() {
        let run = settled("run", at: 0, length: 64)

        #expect(TaskRunSummary(run: run, outline: nil).text == "Worked for 1m 4s")
    }
}

private let start = Date(timeIntervalSince1970: 1_800_000_000)
private let person = MessageAuthorPresentation(id: "user-zach", name: "Zach", avatarURL: nil, isViewer: true)
private let agent = MessageAuthorPresentation(id: "agent-task", name: "Forge", avatarURL: nil, kind: .captain)

private func message(_ id: String, by author: MessageAuthorPresentation, at offset: TimeInterval, runID: String? = nil) -> MessagePresentation {
    MessagePresentation(id: id, author: author, content: id, createdAt: start.addingTimeInterval(offset), runID: runID)
}

private func settled(_ runID: String, at offset: TimeInterval, length: TimeInterval = 5) -> TaskRun {
    TaskRun(
        runID: runID,
        phase: .completed,
        startedAt: start.addingTimeInterval(offset),
        endedAt: start.addingTimeInterval(offset + length)
    )
}
