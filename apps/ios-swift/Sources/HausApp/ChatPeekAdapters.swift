import HausModels
import HausUI

extension HausStore {
    /// What a Home or Tasks row's long-press peek reads: the held page of the
    /// chat the row opens, loading it when none is held.
    var chatPeekSource: ChatPeekSource {
        ChatPeekSource(
            transcript: { [weak self] target in self?.chatPeekTranscript(target) },
            load: { [weak self] target in
                guard let self, let chatID = peekChatID(target) else { return }
                await loadMessages(chatID: chatID)
            }
        )
    }

    private func chatPeekTranscript(_ target: HomeRowTarget) -> ChatPeekTranscript? {
        guard let chatID = peekChatID(target) else { return nil }
        let messages = hasLoadedMessageHistory(chatID: chatID) ? messagePresentations(chatID: chatID) : nil
        if case .task(let taskID) = target {
            let agentID = taskAgentID(taskID: taskID)
            return .task(messages, agentID: agentID, tint: agentID.map { agentTint(agentID: $0) })
        }
        guard let chat = chatDestinations.lazy.compactMap(\.durableChat).first(where: { $0.id == chatID }) else {
            return nil
        }
        return .chat(messages, kind: chat.kind)
    }

    private func peekChatID(_ target: HomeRowTarget) -> String? {
        switch target {
        case .chat(let chatID): chatID
        case .task(let taskID): taskChatID(taskID: taskID)
        case .captain(let agentID):
            chats.first { $0.captainID == agentID }?.id
                ?? receiptBackedCaptainChatsByChatID.first { $0.value == agentID }?.key
        }
    }
}
