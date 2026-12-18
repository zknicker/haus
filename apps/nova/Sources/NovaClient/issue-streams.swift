import Foundation
import HausModels
import HausTransport

private struct IssueChangeNotice: Decodable, Sendable {
    let serverId: String
    let issueId: String
    let version: Int
}

// Work has two Server streams that aren't in the shared iPhone stream catalog.
extension Conversation {
    func observeIssues(_ path: String, scope input: ServerScopeInput) async throws {
        var attempt = 0
        while !Task.isCancelled {
            let started = Date()
            let events: AsyncThrowingStream<IssueChangeNotice, Error> = client.subscribe(
                path, input: input, onConnected: { [weak self] in
                    await self?.refreshIssues(input.serverID, notice: nil)
                })
            var failure: Error?
            do {
                for try await event in events where event.serverId == input.serverID {
                    refreshIssues(event.serverId, notice: event)
                }
            } catch {
                failure = error
            }
            try Task.checkCancellation()
            let end = RealtimeStreamEnd(error: failure)
            if end == .refused(.membershipLost) || end == .refused(.roleRequired) { return }
            if Date().timeIntervalSince(started) >= RealtimeStreamRestarts.stableInterval { attempt = 0 }
            try await Task.sleep(for: RetryBackoff.delay(attempt: attempt))
            attempt += 1
        }
    }

    private func refreshIssues(_ serverID: String, notice: IssueChangeNotice?) {
        guard server?.id == serverID else { return }
        issuesChanged()
        guard let board = openBoard else { return }
        if let notice, let card = board.card(notice.issueId), card.version >= notice.version { return }
        board.load()
    }
}
