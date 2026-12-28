import Foundation
import HausAppModel
import HausModels
import HausTransport
import HausUI

/// A Task chat's run steps. Any reader of the Task chat may read its agent's
/// turns, outlines and journal, so unlike turn details
/// there is no Owner or Admin gate. Live runs come from `CaptainsModel`, which
/// `agent.onActivity` already feeds; `agent.onExecutionJournal` is held only
/// while the chat is open on a live run.
extension HausStore {
    static let taskRunTurnLimit = 50

    var taskRunsSource: TaskRunsSource {
        TaskRunsSource(
            liveRun: { [weak self] agentID in
                guard let run = self?.captains.liveRunsByAgentID[agentID] else { return nil }
                return TurnLiveRun(agentID: run.agentID, runID: run.runID, startedAt: run.startedAt, events: run.events)
            },
            connect: { [weak self] request, content in
                await self?.connectTaskRuns(request, content: content)
            },
            loadOutlines: { [weak self] agentID, runIDs, content in
                await self?.loadTaskRunOutlines(agentID: agentID, runIDs: runIDs, content: content)
            },
            loadJournal: { [weak self] agentID, runID, content in
                await self?.loadTaskRunJournal(agentID: agentID, runID: runID, content: content)
            },
            stop: { [weak self] agentID in
                guard let self, let serverID = activeServer?.id else { throw HausStoreError.serverUnavailable }
                try await captains.stop(agentID: agentID)
                await captains.reloadAvailability(serverID: serverID)
            }
        )
    }

    private func loadTaskRunJournal(agentID: String, runID: String, content: TaskRunsContent) async {
        do {
            content.setJournal(try await captains.executionJournal(agentID: agentID, runID: runID))
        } catch is CancellationError {
            return
        } catch {
            content.setJournalUnreadable(runID: runID)
            Self.logger.warning("Task run journal failed: \(error.localizedDescription, privacy: .public)")
        }
    }

    private func connectTaskRuns(_ request: TaskRunsRequest, content: TaskRunsContent) async {
        do {
            content.setTurns(try await captains.turns(agentID: request.agentID, limit: Self.taskRunTurnLimit))
            guard let runID = request.liveRunID else { return }
            content.setJournal(try await captains.executionJournal(agentID: request.agentID, runID: runID))
            for try await _ in try captains.executionJournalChanges(agentID: request.agentID, runID: runID) {
                content.setJournal(try await captains.executionJournal(agentID: request.agentID, runID: runID))
            }
        } catch is CancellationError {
            return
        } catch {
            Self.logger.warning("Task run read failed: \(error.localizedDescription, privacy: .public)")
        }
    }

    private func loadTaskRunOutlines(agentID: String, runIDs: [String], content: TaskRunsContent) async {
        do {
            content.setOutlines(try await captains.executionOutlines(agentID: agentID, runIDs: runIDs))
        } catch is CancellationError {
            return
        } catch {
            Self.logger.warning("Task run outlines failed: \(error.localizedDescription, privacy: .public)")
        }
    }

    func taskAgentID(taskID: String) -> String? {
        tasks.record(taskID: taskID)?.agentID
    }
}
