import HausModels
import HausTransport

extension Conversation {
    package var mentionOptions: [MentionOption]? { chatID.flatMap { mentionOptionsByChat[$0] } }

    package func readSkillMentionOptions(addressedAgentIDs: [String]) async -> [MentionOption]? {
        guard let chatID, let ticket = scope.ticket, selected?.isReadOnly != true else { return nil }
        do {
            let roster: MentionOptions = try await client.query("chat.mentionOptions", input: ChatMentionOptionsInput(
                agentIDs: addressedAgentIDs, chatID: chatID, serverID: ticket.serverID))
            try Task.checkCancellation()
            guard scope.isCurrent(ticket), self.chatID == chatID else { return nil }
            return roster.options.filter { $0.kind == .skill }
        } catch {
            guard !Task.isCancelled, scope.isCurrent(ticket), self.chatID == chatID else { return nil }
            print("Skill mention options failed", error.localizedDescription)
            return []
        }
    }

    func refreshMentionOptions() {
        mentionRead?.cancel()
        guard let chatID, let ticket = scope.ticket, selected?.isReadOnly != true else {
            mentionRead = nil
            return
        }
        let input = ChatMentionOptionsInput(chatID: chatID, serverID: ticket.serverID)
        mentionRead = Task {
            do {
                let roster: MentionOptions = try await client.query("chat.mentionOptions", input: input)
                try Task.checkCancellation()
                guard scope.isCurrent(ticket), self.chatID == chatID else { return }
                let options = roster.options.filter { $0.kind != nil }
                if mentionOptionsByChat[chatID] != options {
                    mentionOptionsByChat[chatID] = options
                    changed()
                }
            } catch {
                guard !Task.isCancelled, scope.isCurrent(ticket), self.chatID == chatID else { return }
                print("Mention options failed", error.localizedDescription)
                if mentionOptionsByChat[chatID] == nil {
                    mentionOptionsByChat[chatID] = []
                    changed()
                }
            }
        }
    }
}
