import Foundation
@testable import HausModels
@testable import HausUI
import Testing

/// Where a Task chat hangs each stretch of a run's work, ported from desktop's
/// `task-run-placement.test.ts`.
struct TaskRunPlacementTests {
    @Test func eachReplyLeadsWithTheWorkSinceTheRunsPreviousReply() {
        let ask = message("m1", by: person, at: 0)
        let first = message("m2", by: agent, at: 60, runID: "run-1")
        let second = message("m3", by: agent, at: 120, runID: "run-1")
        let placement = TaskRunPlacement(
            messages: [ask, first, second],
            runs: [settled("run-1", at: 10, length: 200)],
            hasOlderHistory: false
        )

        #expect(placement.inTurn["m2"]?.window == TaskWorkWindow(from: nil, to: date(60), isLast: false))
        #expect(placement.inTurn["m3"]?.window == TaskWorkWindow(from: date(60), to: date(120), isLast: false))
        #expect(placement.trailing.map(\.id) == ["run-1:last"])
        #expect(placement.trailing.first?.window == TaskWorkWindow(from: date(120), to: nil, isLast: true))
        #expect(placement.outlineRunIDs == ["run-1"])
    }

    @Test func aRunsLastWorkSitsBeforeTheFirstMessageAfterItEndedAndALateOneTrails() {
        let ask = message("m1", by: person, at: 0)
        let later = message("m2", by: person, at: 600)
        let runs = [settled("quiet", at: 30), settled("late", at: 900)]
        let placement = TaskRunPlacement(messages: [ask, later], runs: runs, hasOlderHistory: false)

        #expect(placement.beforeMessage["m2"]?.map(\.run.runID) == ["quiet"])
        #expect(placement.beforeMessage["m2"]?.first?.window == .wholeRun)
        #expect(placement.trailing.map(\.run.runID) == ["late"])
    }

    @Test func aLiveRunWaitsAtTheEndEvenAfterItWrites() {
        let ask = message("m1", by: person, at: 0)
        let reply = message("m2", by: agent, at: 30, runID: "live")
        let live = TaskRun(runID: "live", phase: .running, startedAt: nil, endedAt: nil)
        let placement = TaskRunPlacement(messages: [ask, reply], runs: [live], hasOlderHistory: false)

        #expect(placement.inTurn["m2"]?.run.runID == "live")
        #expect(placement.trailing.map(\.id) == ["live:last"])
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
}

private let placementStart = Date(timeIntervalSince1970: 1_800_000_000)
private let person = MessageAuthorPresentation(id: "user-zach", name: "Zach", avatarURL: nil, isViewer: true)
private let agent = MessageAuthorPresentation(id: "agent-task", name: "Forge", avatarURL: nil, kind: .captain)

private func date(_ offset: TimeInterval) -> Date {
    placementStart.addingTimeInterval(offset)
}

private func message(_ id: String, by author: MessageAuthorPresentation, at offset: TimeInterval, runID: String? = nil) -> MessagePresentation {
    MessagePresentation(id: id, author: author, content: id, createdAt: date(offset), runID: runID)
}

private func settled(_ runID: String, at offset: TimeInterval, length: TimeInterval = 5) -> TaskRun {
    TaskRun(runID: runID, phase: .completed, startedAt: date(offset), endedAt: date(offset + length))
}
