import Foundation
import HausModels
import HausUI

/// The Task pane's reads: the Task's header and Details, and the files its
/// agent wrote, from `artifact.list` filtered to that agent as creator.
extension HausStore {
    /// Nil until a read names the Task.
    func taskPane(taskID: String) -> TaskPanePresentation? {
        guard let header = taskChatHeader(taskID: taskID) else { return nil }
        let task = tasks.record(taskID: taskID)
        return TaskPanePresentation(
            taskID: taskID,
            header: header,
            details: taskDetails(taskID: taskID, header: header),
            agent: TaskPaneAgent(isLoaded: task != nil, agentID: task?.agentID),
            steers: TaskPaneSteers.unanswered(taskPaneMessages(taskID: taskID), status: task?.status)
        )
    }

    /// The Task's Details and Setup; nil until a read names the Task.
    func taskDetails(taskID: String) -> TaskDetailsPresentation? {
        taskChatHeader(taskID: taskID).map { taskDetails(taskID: taskID, header: $0) }
    }

    private func taskDetails(taskID: String, header: TaskChatHeaderPresentation) -> TaskDetailsPresentation {
        TaskDetailsPresentation(
            startedBy: taskStartedBy(taskID: taskID),
            status: header.disc.label,
            checkouts: tasks.checkoutsByTaskID[taskID] ?? [],
            machine: tasks.record(taskID: taskID).flatMap(taskMachineLabel),
            model: header.model
        )
    }

    /// What a failed run's notice names and does.
    func taskRunRecovery(taskID: String, connect: @escaping () -> Void) -> TaskRunRecovery {
        let task = tasks.record(taskID: taskID)
        return TaskRunRecovery(
            modelID: task?.model,
            machine: computers?.first { $0.id == task?.computerID }.map(computerLabel),
            connect: connect,
            retryCheckout: { [tasks] withoutRepo in
                try await tasks.retryCheckout(taskID: taskID, withoutRepo: withoutRepo)
            }
        )
    }

    /// The Machine's name, with its health when it is not healthy; nil until
    /// the Machines load.
    private func taskMachineLabel(_ task: TaskRecord) -> String? {
        guard let computers else { return nil }
        guard let computer = computers.first(where: { $0.id == task.computerID }) else { return "No Machine" }
        let name = computerLabel(computer)
        return computer.health == .healthy ? name : "\(name) · \(computerHealthLabel(computer.health))"
    }

    /// The Task chat's recent messages: its page when this client holds it,
    /// else the latest the origin card carries, then the sends in flight.
    private func taskPaneMessages(taskID: String) -> [TaskPaneMessage] {
        guard let chatID = tasks.chatID(taskID: taskID) ?? transcripts.taskPreview(taskID: taskID)?.chatID else { return [] }
        let durable = messagesByChatID[chatID]?.messages.map { message in
            switch message.author {
            case let .agent(agentID, _): paneMessage(message.id, agentID: agentID, userID: nil, message.content, message.createdAt)
            case let .human(_, userID): paneMessage(message.id, agentID: nil, userID: userID, message.content, message.createdAt)
            case .system: paneMessage(message.id, agentID: "system", userID: nil, message.content, message.createdAt)
            }
        } ?? (transcripts.taskPreview(taskID: taskID)?.recentMessages ?? []).map {
            paneMessage($0.id, agentID: $0.authorAgentID, userID: $0.authorUserID, $0.content, $0.createdAt)
        }
        let landed = Set(durable.map(\.id))
        let sending = (pendingMessagesByChatID[chatID] ?? []).filter { row in
            row.serverMessageID.map { !landed.contains($0) } ?? true
        }
        return durable + sending.map { row in
            TaskPaneMessage(
                id: row.nonce,
                author: actorPresentation(agentID: nil, userID: viewer.id),
                isAgent: false,
                content: row.content,
                createdAt: row.createdAt,
                isSending: row.serverMessageID == nil
            )
        }
    }

    private func paneMessage(_ id: String, agentID: String?, userID: String?, _ content: String, _ createdAt: Date) -> TaskPaneMessage {
        TaskPaneMessage(
            id: id,
            author: agentID == nil ? actorPresentation(agentID: nil, userID: userID) : nil,
            isAgent: agentID != nil,
            content: content,
            createdAt: createdAt,
            isSending: false
        )
    }

    /// The newest files the Task's agent created, across every folder. Nil
    /// when the read fails, which leaves the list blank.
    func taskFiles(agentID: String) async -> [DriveFilePresentation]? {
        guard let serverID = activeServer?.id,
              let input = ArtifactListInput(serverID: serverID, creator: .agent(id: agentID), limit: 100, recursive: true)
        else { return nil }
        do {
            let page = try await client.call(DriveProcedures.list, input)
            guard activeServer?.id == serverID else { return nil }
            return page.artifacts.map { DriveFilePresentation(record: $0) }
        } catch {
            Self.logger.warning("Task files read failed: \(error.localizedDescription, privacy: .public)")
            return nil
        }
    }
}
