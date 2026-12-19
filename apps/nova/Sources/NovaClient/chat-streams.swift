import Foundation
import HausModels
import HausTransport

extension Conversation {
    func selectEngagements(_ input: ChatScopeInput?) {
        guard input != engagements.input else { return }
        engagementStream?.cancel()
        engagementExpiry?.cancel()
        engagementExpiry = nil
        engagements = ChatActivity(input)
        guard let input else {
            engagementStream = nil
            return
        }
        let activation = engagements.activation
        engagementStream = Task { [weak self] in
            await self?.observeEngagements(input, activation: activation)
        }
    }

    func listen(_ scope: ServerScopeInput) async throws {
        try await withThrowingDiscardingTaskGroup { group in
            for path in ["issue.onCreated", "issue.onUpdated"] {
                group.addTask { try await self.observeIssues(path, scope: scope) }
            }
            for stream in [RealtimeStream.taskCreated, .taskUpdated] {
                group.addTask {
                    try await self.observe(stream, scope) { (event: TaskChangedEvent) in
                        guard event.serverID == scope.serverID else { return }
                        self.refreshTasks()
                        if self.sections.current == .tasks { self.sections.show(.tasks, chats: self.chats) }
                        for preview in self.transcript.taskPreviews where preview.taskID == event.taskID {
                            self.transcript.refreshMessage(preview.originMessageID)
                        }
                    }
                }
            }
            group.addTask {
                try await self.observe(.chatLifecycle, scope) { (event: ChatLifecycleEvent) in
                    guard event.serverID == scope.serverID else { return }
                    self.refreshChats()
                    if self.projects.onUpdate != nil { self.projects.loadArchived() }
                }
            }
            group.addTask {
                try await self.observe(.messageCreated, scope) { (event: MessageCreated) in
                    guard event.serverID == scope.serverID else { return }
                    if event.chatID == self.chatID { self.loadMessages() }
                    if event.taskID == nil { self.refreshChats() } else { self.sidebar.refreshUnread() }
                    self.offerAlert(event)
                }
            }
            group.addTask {
                try await self.observe(.chatRead, scope) { (event: ChatReadEvent) in
                    guard event.serverID == scope.serverID else { return }
                    self.observeRead(event)
                    guard event.taskID == nil else { return self.sidebar.refreshUnread() }
                    self.refreshChats(readChatID: event.chatID)
                }
            }
            group.addTask {
                try await self.observe(.messageReactionUpdated, scope) { (event: MessageReactionUpdatedEvent) in
                    guard event.serverID == scope.serverID, event.chatID == self.chatID else { return }
                    self.transcript.refreshMessage(event.messageID)
                }
            }
            group.addTask {
                try await self.observe(.decisionChanged, scope) { (event: DecisionChangedEvent) in
                    guard event.serverID == scope.serverID else { return }
                    if self.sections.current == .inbox { self.reloadSection() }
                    if event.chatID == self.chatID { self.transcript.refreshMessage(event.messageID) }
                }
            }
            group.addTask {
                try await self.observe(.claimChanged, scope) { (event: ClaimChangedEvent) in
                    self.observeClaims(event, scope: scope)
                }
            }
            group.addTask {
                try await self.observe(.agentActivity, scope) { (event: AgentActivityEvent) in
                    self.applyEngagedWork(event)
                    self.turn?.activity(event)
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

    private func observeEngagements(_ input: ChatScopeInput, activation: UUID) async {
        let snapshot = EngagementSnapshot()
        defer { snapshot.cancel() }
        var attempt = 0
        while !Task.isCancelled, engagements.activation == activation {
            let startedAt = Date()
            var failure: Error?
            do {
                let frames: AsyncThrowingStream<ChatEngagementFrame, Error> = client.subscribe(
                    "chat.onEngagement", input: input,
                    onConnected: { [weak self] in
                        await self?.startEngagementSnapshot(input, activation: activation, snapshot: snapshot)
                    }, onDisconnected: { [weak self] in
                        await self?.stopEngagementSnapshot(activation: activation, snapshot: snapshot)
                    })
                for try await frame in frames {
                    guard !Task.isCancelled, engagements.activation == activation else { return }
                    if let event = frame.event { applyEngagement(event) }
                }
            } catch {
                failure = error
            }
            stopEngagementSnapshot(activation: activation, snapshot: snapshot)
            guard !Task.isCancelled, engagements.activation == activation else { return }
            let end = RealtimeStreamEnd(error: failure)
            if end == .refused(.chatMissing) || end == .refused(.membershipLost) || end == .refused(.roleRequired) {
                selectEngagements(nil)
                if end == .refused(.chatMissing) { refreshChats() }
                changed()
                return
            }
            if let failure { print("Chat activity stream ended", failure.localizedDescription) }
            if Date().timeIntervalSince(startedAt) >= RealtimeStreamRestarts.stableInterval { attempt = 0 }
            do {
                try await Task.sleep(for: RetryBackoff.delay(attempt: attempt))
                if end == .unauthorized { try await auth.refreshAfterUnauthorized() }
            } catch {
                if Task.isCancelled { return }
                print("Chat activity reconnect failed", error.localizedDescription)
            }
            attempt += 1
        }
    }

    private func startEngagementSnapshot(_ input: ChatScopeInput, activation: UUID, snapshot: EngagementSnapshot) {
        guard !Task.isCancelled, engagements.activation == activation else { return }
        snapshot.cancel()
        snapshot.task = Task { [weak self] in
            await self?.reloadEngagements(input, activation: activation)
        }
    }

    private func stopEngagementSnapshot(activation: UUID, snapshot: EngagementSnapshot) {
        snapshot.cancel()
        if engagements.activation == activation { engagements.cancelSnapshot() }
    }

    private func reloadEngagements(_ input: ChatScopeInput, activation: UUID) async {
        var attempt = 0
        while !Task.isCancelled, engagements.activation == activation {
            engagements.beginSnapshot()
            do {
                let snapshot: ChatEngagements = try await client.query("chat.engagements", input: input)
                guard !Task.isCancelled, engagements.activation == activation else { return }
                if engagements.replace(snapshot) { changed() }
                return
            } catch {
                guard !Task.isCancelled, engagements.activation == activation else { return }
                engagements.cancelSnapshot()
                print("Chat activity read failed", error.localizedDescription)
                let end = RealtimeStreamEnd(error: error)
                if end == .refused(.chatMissing) || end == .refused(.membershipLost) || end == .refused(.roleRequired) {
                    selectEngagements(nil)
                    if end == .refused(.chatMissing) { refreshChats() }
                    changed()
                    return
                }
                do {
                    try await Task.sleep(for: RetryBackoff.delay(attempt: attempt))
                    if end == .unauthorized { try await auth.refreshAfterUnauthorized() }
                } catch {
                    if Task.isCancelled { return }
                    print("Chat activity snapshot reconnect failed", error.localizedDescription)
                }
                attempt += 1
            }
        }
    }
}

@MainActor private final class EngagementSnapshot {
    var task: Task<Void, Never>?

    func cancel() {
        task?.cancel()
        task = nil
    }
}
