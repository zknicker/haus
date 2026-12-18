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
        guard !reactionPending(messageID: messageID, emoji: emoji) else { return }
        let input = reaction.input(for: message, viewerID: viewerID, serverID: ticket.serverID)
        pendingReactions.append((reaction, !input.remove))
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
            pendingReactions.removeAll { $0.key == reaction }
            changed()
        }
    }

    package func reactionPending(messageID: String, emoji: String) -> Bool {
        guard let chatID else { return false }
        let key = ReactionWrite(chatID: chatID, messageID: messageID, emoji: emoji)
        return pendingReactions.contains { $0.key == key }
    }

    // Only project pending additions. Server messages remain authoritative for the next write.
    package func displayingReactions(_ message: ChatMessage) -> ChatMessage {
        guard !pendingReactions.isEmpty, let viewerID, let chatID else { return message }
        var shown = message
        for (key, adding) in pendingReactions where adding && key.chatID == chatID && key.messageID == message.id {
            let actor = ChatMessageReactionActor(id: viewerID, kind: .human)
            if let i = shown.reactions.firstIndex(where: { $0.emoji == key.emoji }) {
                let actors = shown.reactions[i].actors
                if !actors.contains(where: { $0.id == viewerID && $0.kind == .human }) {
                    shown.reactions[i] = .init(actors: actors + [actor], emoji: key.emoji)
                }
            } else {
                shown.reactions.append(.init(actors: [actor], emoji: key.emoji))
            }
        }
        return shown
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
