import Foundation
import HausModels
import HausTransport

extension Conversation {
    package func toggleReaction(messageID: String, emoji: String) {
        let emoji = emoji.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let chatID, let viewerID, let ticket = scope.ticket, selected?.isReadOnly != true,
            !emoji.isEmpty, emoji.utf16.count <= 64,
            let message = messages?.first(where: { $0.id == messageID })
        else { return }
        let reaction = ReactionWrite(chatID: chatID, messageID: messageID, emoji: emoji)
        guard pendingReactions.insert(reaction).inserted else { return }
        let input = reaction.input(for: message, viewerID: viewerID, serverID: ticket.serverID)
        reactionErrors[chatID] = nil
        changed()
        Task {
            do {
                let _: ChatMessageReactionReceipt = try await client.mutation("chat.react", input: input)
                guard scope.isCurrent(ticket) else { return }
                if self.chatID == chatID { await transcript.refreshMessage(messageID)?.value }
            } catch {
                guard scope.isCurrent(ticket) else { return }
                reactionErrors[chatID] = "Couldn’t update the reaction."
                print("Reaction failed", error.localizedDescription)
                if self.chatID == chatID { transcript.refreshMessage(messageID) }
            }
            guard scope.isCurrent(ticket) else { return }
            pendingReactions.remove(reaction)
            changed()
        }
    }

    package func reactionPending(messageID: String, emoji: String) -> Bool {
        guard let chatID else { return false }
        return pendingReactions.contains(ReactionWrite(chatID: chatID, messageID: messageID, emoji: emoji))
    }
}

struct ReactionWrite: Hashable {
    let chatID: String
    let messageID: String
    let emoji: String

    func input(for message: ChatMessage, viewerID: String, serverID: String) -> ChatMessageReactionInput {
        let remove = message.reactions.first(where: { $0.emoji == emoji })?.actors.contains {
            $0.kind == .human && $0.id == viewerID
        } ?? false
        return ChatMessageReactionInput(emoji: emoji, messageID: messageID, remove: remove, serverID: serverID)
    }
}
