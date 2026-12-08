import HausModels
import SwiftUI

/// The Task agent's run steps: which runs the chat shows and where, and the
/// reads that keep them current while the chat is open.
extension TaskChatView {
    var liveRunID: String? {
        guard let runs, let taskAgentID else { return nil }
        return runs.liveRun(taskAgentID)?.runID
    }

    func runPlacement(messages: [MessagePresentation]) -> TaskRunPlacement {
        guard taskAgentID != nil, let turns = runContent.turns else { return .empty }
        let runs = TaskRun.merged(turns: turns, liveRunID: liveRunID, settlingRunID: runContent.settlingRunID)
        return TaskRunPlacement(messages: messages, runs: runs, hasOlderHistory: history.hasOlder)
    }

    func runSteps(_ runs: [TaskRun]) -> some View {
        ForEach(runs) { run in
            TaskRunStepsRow(
                run: run,
                outline: runContent.outline(runID: run.runID),
                journal: runContent.journal,
                isExpanded: expandedRunIDs.contains(run.runID)
            ) {
                withAnimation(.snappy(duration: 0.2)) {
                    if expandedRunIDs.contains(run.runID) {
                        expandedRunIDs.remove(run.runID)
                    } else {
                        expandedRunIDs.insert(run.runID)
                    }
                }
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
