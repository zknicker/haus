import HausModels
import SwiftUI

/// The Task agent's run steps: which runs the chat shows and where, and the
/// reads that keep them current while the chat is open.
extension TaskChatView {
    /// The Task's own word first, as desktop reads `task.activeRunId`, then
    /// the agent's live activity, which can arrive before the Task's reread.
    var liveRunID: String? {
        guard let runs, let taskAgentID else { return nil }
        return taskActiveRunID ?? runs.liveRun(taskAgentID)?.runID
    }

    func runPlacement(messages: [MessagePresentation]) -> TaskRunPlacement {
        guard taskAgentID != nil, let turns = runContent.turns else { return .empty }
        let runs = TaskRun.merged(turns: turns, liveRunID: liveRunID, settlingRunID: runContent.settlingRunID)
        return TaskRunPlacement(messages: messages, runs: runs, hasOlderHistory: history.hasOlder)
    }

    func workStretches(_ stretches: [TaskWorkStretch]) -> some View {
        ForEach(stretches) { stretch in
            TaskWorkStretchRow(
                stretch: stretch,
                outline: runContent.outline(runID: stretch.run.runID),
                journal: runContent.journalsByRunID[stretch.run.runID],
                isExpanded: expandedStretchIDs.contains(stretch.id),
                expandedStepIDs: expandedStepIDs,
                onToggle: { toggleStretch(stretch) },
                onToggleStep: { stepID in
                    withAnimation(.snappy(duration: 0.2)) { expandedStepIDs.formSymmetricDifference([stepID]) }
                }
            )
        }
    }

    /// Whether any stretch in the list draws a row, so an empty lead takes no space.
    func showsWork(_ stretches: [TaskWorkStretch]) -> Bool {
        stretches.contains { stretch in
            TaskWorkStretchRow.summary(
                stretch: stretch,
                outline: runContent.outline(runID: stretch.run.runID),
                journal: runContent.journalsByRunID[stretch.run.runID]
            ).map { !$0.isQuiet } ?? false
        }
    }

    /// Opens or folds a stretch; opening a settled run reads its journal, whose
    /// thoughts and calls say more than its outline.
    private func toggleStretch(_ stretch: TaskWorkStretch) {
        let opens = !expandedStretchIDs.contains(stretch.id)
        withAnimation(.snappy(duration: 0.2)) { expandedStretchIDs.formSymmetricDifference([stretch.id]) }
        let runID = stretch.run.runID
        guard opens, !stretch.run.isRunning, runContent.journalsByRunID[runID] == nil, let runs, let taskAgentID else { return }
        Task { await runs.loadJournal(taskAgentID, runID, runContent) }
    }

    /// Stops the Task's agent while it works, as desktop's composer Stop does.
    var composerStop: ComposerStop? {
        guard let runs, let taskAgentID, liveRunID != nil else { return nil }
        return ComposerStop(isStopping: isStopping) {
            guard !isStopping else { return }
            isStopping = true
            Task {
                do {
                    try await runs.stop(taskAgentID)
                } catch {
                    stopFailure = error.localizedDescription
                }
                isStopping = false
            }
        }
    }

    func loadOutlines(_ runIDs: [String]) async {
        guard let runs, let taskAgentID else { return }
        let missing = runIDs.filter { runContent.outlinesByRunID[$0] == nil }
        guard !missing.isEmpty else { return }
        await runs.loadOutlines(taskAgentID, missing, runContent)
    }
}

extension View {
    /// Says why the Server refused the composer's Stop.
    func taskStopFailureAlert(_ message: Binding<String?>) -> some View {
        alert(
            "Couldn't Stop the Task",
            isPresented: Binding(get: { message.wrappedValue != nil }, set: { if !$0 { message.wrappedValue = nil } }),
            presenting: message.wrappedValue
        ) { _ in
            Button("OK", role: .cancel) {}
        } message: { text in
            Text(text)
        }
    }

    /// Reads the Task agent's turns and follows its live run's journal, again
    /// whenever a run starts or settles.
    func followsTaskRuns(
        runs: TaskRunsSource?,
        agentID: String?,
        content: TaskRunsContent,
        liveRunID: String?
    ) -> some View {
        modifier(TaskRunsFollower(runs: runs, agentID: agentID, reads: content, liveRunID: liveRunID))
    }
}

private struct TaskRunsFollower: ViewModifier {
    let runs: TaskRunsSource?
    let agentID: String?
    let reads: TaskRunsContent
    let liveRunID: String?

    func body(content: Content) -> some View {
        content
            .task(id: request) {
                guard let runs, let request else { return }
                await runs.connect(request, reads)
            }
            .onChange(of: liveRunID) { previous, _ in
                if let previous { reads.settle(runID: previous) }
            }
    }

    private var request: TaskRunsRequest? {
        agentID.map { TaskRunsRequest(agentID: $0, liveRunID: liveRunID) }
    }
}
