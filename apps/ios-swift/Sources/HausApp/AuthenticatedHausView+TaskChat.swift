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
    }

    private func taskChatDestination(_ taskID: String) -> some View {
        let chatID = store.taskChatID(taskID: taskID)
        let origin = store.taskOrigin(taskID: taskID)
        let agentID = store.taskAgentID(taskID: taskID)
        return TaskChatView(
            header: store.taskChatHeader(taskID: taskID),
            startedBy: store.taskStartedBy(taskID: taskID),
            details: store.taskDetails(taskID: taskID),
            onOpenOrigin: {
                guard let origin else { return }
                router.open(route(forChatID: origin.chatID, messageID: origin.messageID))
            },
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
            workPill: store.workPill(.task(taskID)),
            onOpenWork: { router.open(.work(.task(taskID))) },
            runs: store.taskRunsSource,
            taskAgentID: agentID,
            taskActiveRunID: store.taskDetail(taskID: taskID)?.activeRunID,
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

    func viewingTaskChatID(_ taskID: String) -> String? {
        store.opensTaskAsChat(taskID: taskID) == true ? store.taskChatID(taskID: taskID) : nil
    }
}
