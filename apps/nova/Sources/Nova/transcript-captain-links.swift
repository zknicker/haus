import Foundation
import HausModels
import NovaClient

/// A posted Captain reference opens only an Agent in this viewer's current Server list.
struct TranscriptCaptainLinks: Equatable {
    private let serverID: String?
    private let targets: [String: String]

    @MainActor init(_ client: Conversation) {
        let serverID = client.server?.id
        self.serverID = serverID
        var targets: [String: String] = [:]
        for agent in client.sidebar.agents where agent.serverID == serverID {
            targets["agent://" + agent.id] = agent.id
        }
        self.targets = targets
    }

    func agentID(for url: URL, in message: ChatMessage?) -> String? {
        guard let serverID, message?.serverID == serverID else { return nil }
        return targets[url.absoluteString]
    }

    /// A Captain's name above its messages can mention it only when it is in the same list.
    func canMention(_ agentID: String, in message: ChatMessage?) -> Bool {
        guard let serverID, message?.serverID == serverID else { return false }
        return targets.values.contains(agentID)
    }
}
