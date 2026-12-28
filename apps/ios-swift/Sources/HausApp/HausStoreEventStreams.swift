import Foundation
import HausModels
import HausTransport
import OSLog

/// Starting, stopping, and restarting the Server's focused live streams.
///
/// Each subscription is its own task. The transport reconnects transport
/// failures inside a stream and reports each attempt; an error it will not
/// retry, or a stream the Server completed, ends that stream alone. The Store
/// then restarts it with capped backoff, or follows its refusal class, and its
/// siblings never notice. Every start of a stream reconciles only the
/// projections it owns.
extension HausStore {
    func startEventStreams(serverID: String) {
        stopEventStreams()
        realtimeServerID = serverID
        streamRestarts = RealtimeStreamRestarts()
        for stream in RealtimeStream.liveSession {
            startStream(stream, serverID: serverID)
        }
    }

    func stopEventStreams() {
        flushLiveChatEventsBeforeTeardown()
        streamRestartTasks.values.forEach { $0.cancel() }
        streamRestartTasks = [:]
        recoveryFlush?.cancel()
        recoveryFlush = nil
        realtimeReconciliation.cancelPending()
        realtimeServerID = nil
        eventTasks.cancelAll()
    }

    private func startStream(_ stream: RealtimeStream, serverID: String) {
        guard stream.joinsLiveSession else { return }
        let task: Task<Void, Never> = switch stream {
        case .messageCreated:
            streamTask(stream, serverID: serverID) { (store, event: MessageCreatedEvent) in
                await store.receive(.messageCreated(event), serverID: serverID)
            }
        case .messageReactionUpdated:
            streamTask(stream, serverID: serverID) { (store, event: MessageReactionUpdatedEvent) in
                await store.receive(.reactionUpdated(event), serverID: serverID)
            }
        case .chatRead:
            streamTask(stream, serverID: serverID) { (store, event: ChatReadEvent) in
                await store.receive(.read(event), serverID: serverID)
            }
        case .chatLifecycle:
            streamTask(stream, serverID: serverID) { (store, event: ChatLifecycleEvent) in
                await store.receive(.lifecycle(event), serverID: serverID)
            }
        case .claimChanged:
            streamTask(stream, serverID: serverID) { (store, event: ClaimChangedEvent) in
                await store.receive(.claimChanged(event), serverID: serverID)
            }
        case .decisionChanged:
            streamTask(stream, serverID: serverID) { (store, event: DecisionChangedEvent) in
                await store.receive(.decisionChanged(event), serverID: serverID)
            }
        case .taskCreated, .taskUpdated:
            streamTask(stream, serverID: serverID) { (store, event: TaskChangedEvent) in
                await store.receive(.taskChanged(event), serverID: serverID)
            }
        case .taskFollowUpdated:
            streamTask(stream, serverID: serverID) { (store, event: TaskFollowUpdatedEvent) in
                await store.receive(.taskFollowUpdated(event), serverID: serverID)
            }
        case .taskCheckoutsChanged:
            streamTask(stream, serverID: serverID) { (store, event: TaskCheckoutsChangedEvent) in
                guard event.serverID == serverID else { return }
                await store.tasks.refreshCheckouts(taskID: event.taskID)
            }
        case .agentLifecycle:
            streamTask(stream, serverID: serverID) { (store, event: AgentLifecycleEvent) in
                store.handle(lifecycleEvent: event)
            }
        case .agentActivity:
            streamTask(stream, serverID: serverID) { (store, event: AgentActivityEvent) in
                store.handle(activityEvent: event)
            }
        case .computerUpdated:
            // The event names no Agent, so it refreshes what the stream owns
            // through the same coalesced pass its start uses: a burst of
            // inventory or update reports costs one round of reads.
            streamTask(stream, serverID: serverID) { (store, event: ComputerUpdatedEvent) in
                guard event.serverID == serverID else { return }
                store.requestRecovery(stream.ownedProjections, serverID: serverID)
            }
        case .serverUpdated:
            streamTask(stream, serverID: serverID) { (store, event: ServerUpdatedEvent) in
                guard event.serverID == serverID else { return }
                await store.reloadServerList(serverID: serverID)
            }
        case .projectUpdated:
            // One Project's settings changed; `project.list` is read whole, so
            // a burst of updates shares the coalesced pass its start uses.
            streamTask(stream, serverID: serverID) { (store, event: ProjectUpdatedEvent) in
                guard event.serverID == serverID else { return }
                store.requestRecovery(stream.ownedProjections, serverID: serverID)
            }
        case .artifactUpdated:
            // The named file's preview reads at once (every open one for a
            // null id); the listings share the coalesced pass.
            streamTask(stream, serverID: serverID) { (store, event: ArtifactUpdatedEvent) in
                guard event.serverID == serverID else { return }
                store.requestRecovery([.driveListings], serverID: serverID)
                await store.drive.refreshFiles(changedArtifact: event.artifactID)
            }
        case .agentUpdated, .agentExecutionJournal, .modelConnectionsUpdated:
            preconditionFailure("\(stream.path) is not part of the live session.")
        }
        eventTasks.replace(stream, with: task)
    }

    private func streamTask<Event: Decodable & Sendable>(
        _ stream: RealtimeStream,
        serverID: String,
        handle: @escaping @MainActor (HausStore, Event) async -> Void
    ) -> Task<Void, Never> {
        let events: AsyncThrowingStream<Event, Error> = client.subscribe(
            stream.path,
            input: ServerScopedInput(serverId: serverID),
            onConnected: { [weak self] in
                await self?.streamConnected(stream, serverID: serverID)
            },
            // Each failed transport attempt is reported here; the header's
            // grace period absorbs a quick reconnect.
            onDisconnected: { [weak self] in
                guard stream.reportsOutage, let self else { return }
                await self.markDisconnected()
            }
        )
        return Task { [weak self] in
            var failure: Error?
            do {
                for try await event in events {
                    guard !Task.isCancelled, let self else { return }
                    await handle(self, event)
                }
            } catch {
                failure = error
            }
            // A cancelled stream is a teardown we asked for, not an outage.
            guard !Task.isCancelled, let self else { return }
            let reason = failure?.localizedDescription ?? "completed by the Server"
            Self.logger.warning("\(stream.path, privacy: .public) stream ended: \(reason, privacy: .public)")
            streamEnded(stream, serverID: serverID, end: RealtimeStreamEnd(error: failure))
        }
    }

    /// A stream (re)connected. Recovery is anchored to this start: a read that
    /// finished before it may have missed a commit whose event fired before
    /// the subscription existed, so every start (first connect, reconnect,
    /// restart) reconciles what the stream owns. Reads begun after this start
    /// are skipped, and starts landing together share one pass.
    private func streamConnected(_ stream: RealtimeStream, serverID: String) async {
        guard realtimeServerID == serverID, activeServer?.id == serverID else { return }
        if stream.reportsOutage { markConnected() }
        let isRestart = streamRestarts.connected(stream, at: Date())
        if stream.tailsLoadedListsOnStart { tailLoadedTranscripts() }
        requestRecovery(stream.startReconciliation(isRestart: isRestart), serverID: serverID)
    }

    private func streamEnded(_ stream: RealtimeStream, serverID: String, end: RealtimeStreamEnd) {
        guard realtimeServerID == serverID else { return }
        if stream.reportsOutage { markDisconnected() }
        switch streamRestarts.ended(stream, by: end, at: Date()) {
        case .stop:
            Self.logger.notice("\(stream.path, privacy: .public) stopped: role required")
        case .membershipLost:
            Task { await self.handleMembershipLost(serverID: serverID) }
        case let .restart(delay, reauthenticate):
            scheduleRestart(stream, serverID: serverID, after: delay, reauthenticate: reauthenticate)
        }
    }

    private func scheduleRestart(
        _ stream: RealtimeStream,
        serverID: String,
        after delay: Duration,
        reauthenticate: Bool
    ) {
        streamRestartTasks[stream]?.cancel()
        streamRestartTasks[stream] = Task { [weak self] in
            try? await Task.sleep(for: delay)
            guard !Task.isCancelled, let self else { return }
            streamRestartTasks[stream] = nil
            guard case .loaded = state, activeServer?.id == serverID, realtimeServerID == serverID else { return }
            if reauthenticate {
                // The next connect reads the refreshed Haus AppSession token.
                do {
                    try await authClient.refreshAfterUnauthorized()
                } catch {
                    Self.logger.warning("Session token refresh failed: \(error.localizedDescription, privacy: .public)")
                }
                guard !Task.isCancelled, realtimeServerID == serverID else { return }
            }
            startStream(stream, serverID: serverID)
        }
    }

    /// `membership_lost`: final for every stream of the Server. Closes the
    /// siblings, cancels in-flight reads (a cancelled read writes nothing),
    /// clears the Server's state, snapshot, and drafts, and reloads the
    /// Server list, which picks another Server or the empty state. Idempotent:
    /// several streams may end with the refusal.
    func handleMembershipLost(serverID: String) async {
        guard activeServer?.id == serverID, !membershipLossInFlight else { return }
        membershipLossInFlight = true
        defer { membershipLossInFlight = false }
        Self.logger.notice("Server membership lost; clearing its state")
        lostServer = activeServer
        leaveActiveServer()
        servers.removeAll { $0.id == serverID }
        await lifecycle.membershipLost(serverID)
        await clearDecisionsSnapshot(serverID: serverID)
        state = .loading
        await loadLiveServer(attempt: 0)
    }
}
