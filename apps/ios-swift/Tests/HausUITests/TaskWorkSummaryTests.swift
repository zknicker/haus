import Foundation
@testable import HausModels
@testable import HausUI
import Testing

/// What a stretch of Task work says folded and shows open, ported from
/// desktop's `work-summary.test.ts` and `run-steps-model.test.ts`.
struct TaskWorkSummaryTests {
    @Test func aSettledStretchCountsItsTopLevelWorkByKind() throws {
        let summary = TaskWorkSummary(outline: try outline(), window: .wholeRun, phase: .completed)

        #expect(summary.workCount == 5)
        #expect(summary.line.text == "Worked for 48s · thought for 12s, read 2 files, ran 1 command")
    }

    @Test func aStretchCountsOnlyTheWorkThatStartedInsideIt() throws {
        let replyAt = start.addingTimeInterval(15)
        let before = TaskWorkWindow(from: nil, to: replyAt, isLast: false)
        let after = TaskWorkWindow(from: replyAt, to: nil, isLast: true)

        let lead = TaskWorkSummary(outline: try outline(), window: before, phase: .completed)
        let tail = TaskWorkSummary(outline: try outline(), window: after, phase: .completed)

        #expect(lead.line.text == "Worked for 15s · thought for 12s, read 1 file")
        #expect(tail.line.text == "Worked for 33s · read 1 file, ran 1 command")
    }

    @Test func endingsReadLikeDesktop() throws {
        let outline = try outline()
        #expect(TaskWorkSummary(outline: outline, window: .wholeRun, phase: .failed(reason: nil)).line.lead == "Failed after")
        #expect(TaskWorkSummary(outline: outline, window: .wholeRun, phase: .interrupted).line.lead == "Stopped after")
        #expect(TaskWorkSummary(phase: .running).line.text == "Working")
        #expect(TaskWorkSummary(phase: .running).isQuiet == false)
    }

    @Test func aStretchWithNoWorkSaysNothing() throws {
        let empty = TaskWorkWindow(from: start.addingTimeInterval(47), to: nil, isLast: true)
        #expect(TaskWorkSummary(outline: try outline(), window: empty, phase: .completed).isQuiet)
        #expect(TaskWorkSummary(outline: try outline(), window: empty, phase: .failed(reason: "Timed out")).isQuiet)
    }

    @Test func aLiveStretchLeadsWithWhatItIsDoingNow() throws {
        let summary = TaskWorkSummary(journal: try journal(), window: .wholeRun, phase: .running, now: start.addingTimeInterval(30))

        #expect(summary.line.text == "Reading notes.md… · thought for 4s, ran 1 command")
    }

    @Test func anOpenStretchFoldsItsThoughtsUnderTheirTitles() throws {
        let steps = TurnJournalSteps.steps(try journal(), window: .wholeRun)

        #expect(steps.map(\.label) == ["Planning the fix", "Ran swift test", "Reading notes.md"])
        #expect(steps[0].mark == .thought)
        #expect(steps[0].detail?.body == "Read the failing test first.")
        #expect(steps[1].mark == .tool(.shell))
        #expect(steps.last?.isRunning == true)
    }

    @Test func aThoughtWithNoTitleKeepsItsWholeText() {
        let plain = ThoughtText("Just thinking.")
        #expect(plain.title == nil && plain.body == "Just thinking.")
        let titled = ThoughtText("**Plan**")
        #expect(titled.title == "Plan" && titled.body == nil)
        let both = ThoughtText("**Plan** then act")
        #expect(both.title == "Plan" && both.body == "then act")
    }

    private func outline() throws -> AgentExecutionOutline {
        try decode("""
        {"runId":"run_0","startedAt":"2027-01-15T08:00:00.000Z","durationMs":48000,"status":"completed","steps":[
          {"id":"1","kind":"bookkeeping","label":"Checked messages","depth":0,"startOffsetMs":0,"status":"completed"},
          {"id":"2","kind":"reasoning","label":"Reasoning","depth":0,"startOffsetMs":1000,"durationMs":12000,"status":"completed"},
          {"id":"3","kind":"tool","toolKind":"file-read","label":"Read a.md","depth":0,"startOffsetMs":13000,"status":"completed"},
          {"id":"4","kind":"tool","toolKind":"file-read","label":"Read inner.md","depth":1,"parentId":"3","startOffsetMs":20000,"status":"completed"},
          {"id":"5","kind":"tool","toolKind":"file-read","label":"Read b.md","depth":0,"startOffsetMs":20000,"status":"completed"},
          {"id":"6","kind":"tool","toolKind":"shell","label":"Ran tests","depth":0,"startOffsetMs":30000,"status":"completed"},
          {"id":"7","kind":"tool","toolKind":"message","label":"Sent a message","depth":0,"startOffsetMs":46000,"status":"completed"}
        ]}
        """)
    }

    private func journal() throws -> AgentExecutionJournal {
        try decode("""
        {"runId":"run_1","startedAt":"2027-01-15T08:00:00.000Z","status":"running","reasoning":[
          {"id":"r1","startedAt":"2027-01-15T08:00:01.000Z","endedAt":"2027-01-15T08:00:05.000Z",
           "text":"**Planning the fix**\\n\\nRead the failing test first."}
        ],"tools":[
          {"toolCallId":"t1","toolName":"Bash","status":"completed","startedAt":"2027-01-15T08:00:06.000Z",
           "endedAt":"2027-01-15T08:00:20.000Z","input":{"command":"swift test"}},
          {"toolCallId":"t2","toolName":"Read","status":"running","startedAt":"2027-01-15T08:00:21.000Z",
           "input":{"file_path":"/repo/notes.md"}}
        ]}
        """)
    }

    private func decode<Value: Decodable>(_ json: String) throws -> Value {
        try HausJSON.decoder().decode(Value.self, from: Data(json.utf8))
    }
}

private let start = ISO8601DateFormatter().date(from: "2027-01-15T08:00:00Z")!
