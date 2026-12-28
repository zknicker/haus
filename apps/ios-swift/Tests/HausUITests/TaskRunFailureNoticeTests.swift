import Foundation
@testable import HausModels
@testable import HausUI
import Testing

/// What a failed run's notice says, ported from desktop's
/// `run-failure-notice.test.ts` and `run-steps-failure.test.ts`.
struct TaskRunFailureNoticeTests {
    @Test func aDisconnectedModelNamesItsProviderAndMachine() {
        let onMachine = notice("authentication", machine: "Zach's MacBook Pro", modelID: "gpt-5.6-sol")
        #expect(onMachine.kind == .connection)
        #expect(onMachine.title == "Agent could not reply")
        #expect(onMachine.description == "ChatGPT is disconnected on Zach's MacBook Pro.")
        #expect(notice("authentication", modelID: "claude-opus-5").description == "Claude is disconnected.")
    }

    @Test func aModelHausNoLongerOffersSaysSo() {
        let retired = notice("authentication", cause: "No connection. Connect one.", modelID: "grok-4.7")
        #expect(retired.kind == .failed)
        #expect(retired.title == "Agent could not reply")
        #expect(retired.description == "Haus does not offer grok-4.7.")
        #expect(retired.detail == nil)
    }

    @Test func aRepoThatWouldNotOpenGivesItsReasonThenTheRest() {
        let unopened = notice(
            "checkout",
            cause: "Haus could not open acme/app. Could not clone acme/app: the Haus GitHub App needs access. Ask an Admin."
        )
        #expect(unopened.kind == .checkout)
        #expect(unopened.title == "Haus could not open acme/app")
        #expect(unopened.description == "Could not clone acme/app: the Haus GitHub App needs access. Ask an Admin.")

        let silent = notice("checkout")
        #expect(silent.title == "Repo could not be opened")
        #expect(silent.description == nil)
    }

    @Test func anyOtherFailureNamesItsReasonAndTheStepItStoppedAt() {
        let step = TurnStep(id: "call", label: "bun test", isRunning: false, isFailed: true)
        let stopped = notice("timeout", failedStep: step)
        #expect(stopped.title == "Timed out")
        #expect(stopped.description == "Stopped at bun test.")
        #expect(stopped.failedStepID == "call")

        let bare = notice(nil)
        #expect(bare.title == "The run failed")
        #expect(bare.description == nil)
        #expect(notice("update").title == "Cut off by a Haus update")
    }

    @Test func aCauseKeepsItsFirstSentenceAndTheFullTextWhenThatSaysMore() {
        #expect(cause("Timed out. Try again.")?.reason == "Timed out")
        #expect(cause("Timed out. Try again.")?.detail == "Timed out. Try again.")
        #expect(cause("Timed out.")?.reason == "Timed out")
        #expect(cause("Timed out.")?.detail == nil)
        #expect(cause("  ") == nil)
        #expect(cause(nil) == nil)
    }

    @Test func aCauseReadsTheMessageInsideAJSONPayload() {
        let raw = #"API Error: 529 {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}"#
        #expect(cause(raw)?.reason == "Overloaded")
        #expect(cause(raw)?.detail == raw)
        #expect(cause(#"{"message":"Model not found."}"#)?.reason == "Model not found")
        let cut = #"API Error: 529 {"type":"error""#
        #expect(cause(cut)?.reason == cut)
        #expect(cause(cut)?.detail == nil)
    }

    @Test @MainActor func aMissingJournalCountsAsReadSoTheNoticeCanShow() {
        let content = TaskRunsContent()
        #expect(!content.hasReadJournal(runID: "run_1"))
        content.setJournal(.missing(agentID: "agt", runID: "run_1"))
        #expect(content.hasReadJournal(runID: "run_1"))
        #expect(content.revision == 1)
    }

    private func cause(_ message: String?) -> TaskRunFailureCause? {
        TaskRunFailureCause(message: message)
    }

    private func notice(
        _ kind: String?,
        cause message: String? = nil,
        failedStep: TurnStep? = nil,
        machine: String? = nil,
        modelID: String? = nil
    ) -> TaskRunFailureNotice {
        TaskRunFailureNotice(
            failureKind: kind,
            cause: cause(message),
            failedStep: failedStep,
            machine: machine,
            modelID: modelID
        )
    }
}
