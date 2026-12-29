import HausAppModel
import HausModels
import HausUI
import SwiftUI

extension AuthenticatedHausView {
    @ViewBuilder
    func taskDestination(_ taskID: String) -> some View {
        Group {
            switch store.opensTaskAsChat(taskID: taskID) {
            case true?:
                taskChatDestination(taskID)
            case false?:
                TaskDetailView(
                    taskID: taskID,
                    source: store.taskDetailSource,
                    onOpenMention: openTaskMention,
                    onOpenReminder: openTaskReminder
                )
            case nil:
                Color.clear
            }
        }
        .keepsToolbarItemsWhileTyping()
        .task { try? await store.reloadTaskDetail(taskID: taskID) }
        .task { await store.loadTaskCheckouts(taskID: taskID) }
    }

    private func taskChatDestination(_ taskID: String) -> some View {
        let chatID = store.taskChatID(taskID: taskID)
        let origin = store.taskOrigin(taskID: taskID)
        let agentID = store.taskAgentID(taskID: taskID)
        return TaskChatView(
            header: store.taskChatHeader(taskID: taskID),
            startedBy: store.taskStartedBy(taskID: taskID),
            details: store.taskDetails(taskID: taskID),
            onOpenOrigin: { openTaskStart(taskID) },
            onOpenPullRequest: { openPullRequest($0, taskID: taskID) },
            messages: { chatID.map { store.messagePresentations(chatID: $0) } ?? [] },
            isLoaded: store.isTaskChatLoaded(chatID: chatID),
            isConnected: store.isConnected,
            isReadOnly: origin.flatMap { store.chatsByID[$0.chatID]?.isReadOnly } ?? false,
            draft: store.draftBinding(for: .task(taskID)),
            composerInteraction: store.composerInteraction(for: .task(taskID)),
            onSend: { content, attachments in
                guard let chatID else { return false }
                return await store.send(
                    content,
                    to: chatID,
                    attachments: attachments,
                    delivery: TaskDeliveryPreference.current()
                )
            },
            onOpenAttachment: { attachment in
                try await store.downloadAttachment(attachment)
            },
            history: chatID.map { store.messageHistory(chatID: $0) } ?? .init(),
            engagementChatID: chatID,
            landingMessageID: router.revealedMessageID(in: .task(taskID)),
            editing: store.taskChatEditing(taskID: taskID),
            runs: store.taskRunsSource,
            taskAgentID: agentID,
            taskActiveRunID: store.taskDetail(taskID: taskID)?.activeRunID,
            recovery: store.taskRunRecovery(taskID: taskID) { router.openSettings(.models) },
            taskAgentTint: agentID.map { store.agentTint(agentID: $0) },
            mentionOptions: chatID.map { store.mentionOptions(chatID: $0) } ?? [],
            onLoadMentionOptions: {
                guard let chatID else { return }
                await store.loadMentionOptions(chatID: chatID)
            },
            onVisibleMessagesChange: { messageIDs in
                guard let chatID else { return }
                store.reportVisibleMessages(chatID: chatID, messageIDs: messageIDs)
            }
        )
        .environment(\.composerPoseKey, String(describing: ComposerDestination.task(taskID)))
        .task(id: chatID) { await store.loadWork(.task(taskID), includingFiles: false) }
    }

    func openPullRequest(_ pull: PullRequestKey, taskID: String) {
        Task { await pullRequestOpening.open(pull, taskID: taskID, tasks: store.tasks, router: router) }
    }

    /// Opens where a Task started: the Task that started it, else its origin message.
    func openTaskStart(_ taskID: String) {
        guard let task = store.tasks.record(taskID: taskID) else { return }
        if let parent = task.parentTask {
            router.open(.task(taskID: parent.id, messageID: parent.originSequence == nil ? nil : task.origin?.messageID))
        } else if let origin = task.origin {
            router.open(route(forChatID: origin.chatID, messageID: origin.messageID))
        }
    }

    func viewingTaskChatID(_ taskID: String) -> String? {
        store.opensTaskAsChat(taskID: taskID) == true ? store.taskChatID(taskID: taskID) : nil
    }
}
