import Foundation
import HausModels
import HausTransport

extension Conversation {
    /// Offers a live message to the shared notifier. Reloads after a reconnect never notify;
    /// only `chat.onMessageCreated` does, and the notifier claims each message once.
    func offerAlert(_ event: MessageCreated) {
        guard let notifier, let viewerID, let serverID = server?.id, serverID == event.serverID,
            notifier.claim(event.messageID)
        else { return }
        guard let facts = event.facts else {
            print("Message notification skipped without addressing facts", event.messageID)
            return
        }
        guard !notifier.isRead(chatID: event.chatID, sequence: event.sequence), notifier.canNotify else { return }
        let chat = chats.first { $0.id == event.chatID }
        let subscribed = facts.kind == .captain && chat?.captainChat?.subscribed == true
        guard let reason = facts.reason(for: viewerID, subscribed: subscribed) else { return }
        let input = ChatMessageInput(serverID: serverID, chatID: event.chatID, messageID: event.messageID)
        Task {
            do {
                let entity: ChatMessageEntity = try await client.query("chat.message", input: input)
                guard server?.id == serverID, self.viewerID == viewerID,
                    !notifier.isRead(chatID: event.chatID, sequence: event.sequence)
                else { return }
                notifier.deliver(MessageAlert(
                    serverID: serverID, chatID: event.chatID, messageID: event.messageID, taskID: event.taskID,
                    reason: reason, title: alertTitle(entity.message.author, chat: chat, reason: reason),
                    body: MessagePreview.line(entity.message.content)))
            } catch {
                print("Message notification read failed", error.localizedDescription)
            }
        }
    }

    func observeRead(_ event: ChatReadEvent) {
        notifier?.read(chatID: event.chatID, sequence: event.sequence)
    }

    private func alertTitle(_ author: ChatAuthor, chat: ChatSummary?, reason: MessageAlertReason) -> String {
        let name = switch author {
        case .agent(let id, let profile): profile?.displayName ?? "Captain \(id.suffix(6))"
        case .human(let profile, _): profile?.displayName ?? "Member"
        case .system: "Haus"
        }
        guard reason != .dm, let chat else { return name }
        let place = chat.kind == .captain ? chat.peerAgentDisplayName : chat.name.map { "#" + $0 }
        return place.map { "\(name) in \($0)" } ?? name
    }
}
