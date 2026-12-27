import HausAppModel
import HausModels
import HausUI
import SwiftUI

/// What a channel's header menu and its Join channel button do.
extension AuthenticatedHausView {
    /// Nil unless the reader is known and isn't in the channel.
    func joinAction(for destination: ChatDestination) -> (@MainActor () async throws -> Void)? {
        guard let chat = channel(destination), let viewer = store.channelViewer,
              !chat.canPost(userID: store.members?.viewerUserID)
        else { return nil }
        return { [store] in try await store.addToChannel(viewer, chatID: chat.id) }
    }

    func channelMenuActions(for destination: ChatDestination) -> [ChatHeaderMenuAction] {
        guard let chat = channel(destination), let viewer = store.channelViewer else { return [] }
        return ChatHeaderMenuAction.channel(isMember: chat.isMember(userID: store.members?.viewerUserID)) { command in
            Task { await perform(command, chatID: chat.id, viewer: viewer) }
        }
    }

    var hasChannelFailure: Binding<Bool> {
        Binding(get: { channelFailure != nil }, set: { if !$0 { channelFailure = nil } })
    }

    private func channel(_ destination: ChatDestination) -> ChatSummary? {
        destination.durableChat.flatMap { store.chatsByID[$0.id] }.flatMap { $0.kind == .channel ? $0 : nil }
    }

    private func perform(_ command: ChannelMenuCommand, chatID: String, viewer: ChannelMember) async {
        do {
            switch command {
            case .rename:
                router.present(.renameChannel(chatID: chatID))
            case .join:
                try await store.addToChannel(viewer, chatID: chatID)
            case .leave:
                try await store.removeFromChannel(viewer, chatID: chatID)
            case .archive:
                try await store.channels.setArchived(true, chatID: chatID)
                while router.visibleConversations.contains(.chat(chatID)) { router.pop() }
                try await store.reloadChannels()
            }
        } catch {
            channelFailure = error.localizedDescription
        }
    }
}
