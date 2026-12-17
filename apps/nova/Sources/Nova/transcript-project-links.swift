import Foundation
import HausModels
import NovaClient

/// A posted reference can use only the channel IDs in this viewer's current Server list.
struct TranscriptProjectLinks: Equatable {
    private let serverID: String?
    private let targets: [String: String]

    @MainActor init(_ client: Conversation) {
        let serverID = client.server?.id
        self.serverID = serverID
        var targets: [String: String] = [:]
        for chat in client.chats where chat.kind == .channel && chat.serverID == serverID && !chat.isReadOnly {
            targets["chat://" + chat.id] = chat.id
        }
        self.targets = targets
    }

    func projectID(for url: URL, in message: ChatMessage?) -> String? {
        guard let serverID, message?.serverID == serverID else { return nil }
        // Project IDs already use URL-safe characters. An exact target keeps paths,
        // message anchors and any other authority or parameters from changing its meaning.
        return targets[url.absoluteString]
    }
}
