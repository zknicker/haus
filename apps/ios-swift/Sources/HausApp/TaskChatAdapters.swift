import Foundation
import HausModels
import HausUI

extension HausStore {
    func taskChatID(taskID: String) -> String? {
        tasks.chatID(taskID: taskID) ?? transcripts.taskPreview(taskID: taskID)?.chatID
    }

    func taskID(forChatID chatID: String) -> String? {
        tasks.taskID(chatID: chatID) ?? transcripts.taskPreview(chatID: chatID)?.taskID
    }

    func opensTaskAsChat(taskID: String) -> Bool? {
        if let task = tasks.record(taskID: taskID) { return task.chatID != nil }
        return taskChatID(taskID: taskID) != nil ? true : nil
    }

    /// The header from the freshest read that names the Task. Only a Task
    /// record carries its activity; a preview says Active or Archived.
    func taskChatHeader(taskID: String) -> TaskChatHeaderPresentation? {
        if let task = tasks.record(taskID: taskID) {
            return TaskChatHeaderPresentation(
                task,
                model: task.model.map { taskModelLabels[$0] ?? $0 },
                pull: TaskHeaderPull(
                    statuses: tasks.pullStatuses(taskID: taskID),
                    readings: tasks.detailsByID[taskID]?.pullRequests ?? []
                )
            )
        }
        if let preview = transcripts.taskPreview(taskID: taskID) {
            return TaskChatHeaderPresentation(
                shortID: preview.shortID,
                title: preview.title,
                disc: TaskDiscState(isArchived: preview.isArchived, status: nil)
            )
        }
        if let task = tasks.unreadTasks?.first(where: { $0.task?.taskID == taskID })?.task {
            return TaskChatHeaderPresentation(
                shortID: task.shortID,
                title: task.title,
                disc: TaskDiscState(isArchived: task.archivedAt != nil, status: nil)
            )
        }
        return nil
    }

    func taskOrigin(taskID: String) -> TaskOrigin? {
        tasks.record(taskID: taskID)?.origin
    }

    /// The Task's Started by: the Task that started it, else the origin message's author and its place,
    /// or with no origin the creator alone. Until the origin message is in
    /// the cache the creator stands in for its author.
    func taskStartedBy(taskID: String) -> TaskStartedByPresentation? {
        guard let task = tasks.record(taskID: taskID) else { return nil }
        if let parent = task.parentTask {
            return TaskStartedByPresentation(person: parent.title, avatarURL: nil, place: nil, origin: nil, opens: true)
        }
        guard let origin = task.origin else {
            let creator = actorPresentation(agentID: task.createdBy.agentID, userID: task.createdBy.userID)
            return creator.map { TaskStartedByPresentation(person: $0.name, avatarURL: $0.avatarURL, place: nil, origin: nil) }
        }
        let message = messagesByChatID[origin.chatID]?.messages.first { $0.id == origin.messageID }
        let author = message.flatMap { authorPresentation($0.author) }
            ?? actorPresentation(agentID: task.createdBy.agentID, userID: task.createdBy.userID)
        return TaskStartedByPresentation(
            person: author?.name ?? "Haus member",
            avatarURL: author?.avatarURL,
            place: originPlace(chatID: origin.chatID),
            origin: origin
        )
    }

    /// Where an origin message was written, as desktop's `originPlace` says it.
    func originPlace(chatID: String) -> String {
        chatsByID[chatID].map(originPlace) ?? unlistedPlace(chatID: chatID)
    }

    func originPlace(_ chat: ChatSummary) -> String {
        switch chat.kind {
        case .channel: "#\(chat.name ?? "channel")"
        case .captain: chat.peerAgentDisplayName.map { "\($0)\u{2019}s Captain chat" } ?? "Captain chat"
        case .dm: "DM"
        case .unknown: "Chat"
        }
    }

    /// A Task's own chat is on no Chat list and goes by its Project, as
    /// `TaskMessagePlace` names it.
    private func unlistedPlace(chatID: String) -> String {
        guard let taskID = taskID(forChatID: chatID) else { return "Chat" }
        let projectID = tasks.record(taskID: taskID)?.projectID
        return (tasks.projects ?? projects.projects)?.first { $0.id == projectID }?.name ?? "Task"
    }

    func isTaskChatLoaded(chatID: String?) -> Bool {
        guard let chatID else { return false }
        return messagesByChatID[chatID] != nil
    }

    /// Where a Chat sits, as a Task names it: `#product`, a Captain's name, a
    /// Task chat's Project, or `DM`, never its peer.
    func conversationLabel(chatID: String) -> String {
        guard let chat = chatsByID[chatID] else { return unlistedPlace(chatID: chatID) }
        return switch chat.kind {
        case .channel: "#\(chat.name ?? "channel")"
        case .captain: chat.peerAgentDisplayName ?? "its Captain"
        case .dm: "DM"
        case .unknown: "Chat"
        }
    }
}
