import Foundation
import HausModels
import HausTransport

extension Conversation {
    func listen(_ scope: ServerScopeInput) async throws {
        try await withThrowingDiscardingTaskGroup { group in
            for stream in [RealtimeStream.taskCreated, .taskUpdated] {
                group.addTask {
                    try await self.observe(stream, scope) { (event: TaskChangedEvent) in
                        guard event.serverID == scope.serverID else { return }
                        self.refreshTasks()
                        if self.sections.current == .tasks { self.sections.show(.tasks, chats: self.chats) }
                    }
                }
            }
            group.addTask {
                try await self.observe(.messageCreated, scope) { (event: MessageCreatedEvent) in
                    guard event.serverID == scope.serverID else { return }
                    if event.chatID == self.chatID { self.loadMessages() }
                    if event.taskID == nil { self.refreshChats() }
                }
            }
            group.addTask {
                try await self.observe(.chatRead, scope) { (event: ChatReadEvent) in
                    guard event.serverID == scope.serverID, event.taskID == nil else { return }
                    self.refreshChats(readChatID: event.chatID)
                }
            }
            group.addTask {
                try await self.observe(.messageReactionUpdated, scope) { (event: MessageReactionUpdatedEvent) in
                    guard event.serverID == scope.serverID, event.chatID == self.chatID else { return }
                    self.transcript.refreshMessage(event.messageID)
                }
            }
        }
    }

    private func observe<Event: Decodable & Sendable>(
        _ stream: RealtimeStream, _ scope: ServerScopeInput, receive: @MainActor (Event) -> Void
    ) async throws {
        while !Task.isCancelled {
            var failure: Error?
            do {
                let events: AsyncThrowingStream<Event, Error> = client.subscribe(
                    stream.path, input: scope,
                    onConnected: { await self.streamChanged(stream, connected: true) },
                    onDisconnected: { await self.streamChanged(stream, connected: false) })
                for try await event in events { receive(event) }
            } catch {
                failure = error
            }
            try Task.checkCancellation()
            streamChanged(stream, connected: false)
            print(stream.path, failure?.localizedDescription ?? "Stream ended")
            switch restarts.ended(stream, by: RealtimeStreamEnd(error: failure), at: Date()) {
            case .restart(let delay, let reauthenticate):
                try await Task.sleep(for: delay)
                if reauthenticate { try await auth.refreshAfterUnauthorized() }
            case .stop:
                return
            case .membershipLost:
                if let failure { throw failure }
                return
            }
        }
    }
}
