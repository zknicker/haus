import HausModels
import HausTransport

extension Conversation {
    package func visible(chatID: String, sequence: Int, focused: Bool) {
        guard self.chatID == chatID, let serverID = server?.id else { return }
        let wasFocused = self.focused
        self.focused = focused && sequence > 0
        guard self.focused else { return }
        let scope = ChatReadScope(serverID: serverID, chatID: chatID)
        let previous = ledger.visibleHighWater(scope)
        let current = ledger.observeVisible(scope, sequence: sequence)
        if !wasFocused || current != previous { acknowledge() }
    }

    func acknowledge() {
        guard let serverID = server?.id, let chatID, focused else { return }
        let reader = viewerID
        Task {
            let scope = ChatReadScope(serverID: serverID, chatID: chatID)
            guard server?.id == serverID, self.chatID == chatID, viewerID == reader,
                let request = ledger.pendingAcknowledgement(scope, foregrounded: focused),
                ledger.begin(request)
            else { return }
            do {
                let receipt: ChatReadReceipt = try await client.mutation(
                    "chat.markRead",
                    input: ChatReadInput(chatID: chatID, sequence: request.sequence, serverID: serverID)
                )
                guard server?.id == serverID, viewerID == reader else { return }
                ledger.succeed(request, sequence: receipt.sequence)
                guard self.chatID == chatID else { return }
                if markerFailed {
                    markerFailed = false
                    changed()
                }
                if let latest = ledger.visibleHighWater(scope), latest > request.sequence { acknowledge() }
            } catch {
                guard server?.id == serverID, viewerID == reader else { return }
                ledger.fail(request)
                print("Mark read failed", error.localizedDescription)
                if self.chatID == chatID {
                    markerFailed = true
                    changed()
                }
            }
        }
    }
}
