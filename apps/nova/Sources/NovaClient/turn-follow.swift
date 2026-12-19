import Foundation
import HausModels
import HausTransport

/// Follows one Agent turn's execution journal. Change notices only mark the journal stale;
/// one read at a time catches up, and only this follow's observers hear about it, so a
/// streaming turn never rebuilds the chat transcript.
@MainActor package final class TurnFollow {
    package enum Link: Equatable, Sendable { case connecting, live, reconnecting, paused, unavailable }

    package let target: AgentRunTarget
    package private(set) var journal: AgentExecutionJournal?
    package private(set) var steps: [TurnStep] = []
    package private(set) var missing = false
    package private(set) var readFailed = false
    package private(set) var link = Link.connecting
    package private(set) var reads = 0
    package var changed: () -> Void = {}

    private let client: TRPCClient
    private let reauthenticate: @MainActor () async throws -> Void
    private var stream: Task<Void, Never>?
    private var reading: Task<Void, Never>?
    private var stale = false
    private var generation = 0

    init(_ target: AgentRunTarget, client: TRPCClient, reauthenticate: @escaping @MainActor () async throws -> Void) {
        self.target = target
        self.client = client
        self.reauthenticate = reauthenticate
    }

    package var isFollowing: Bool { stream != nil }

    /// Holds the live stream again and reads whatever was stored while it was away.
    package func resume() {
        guard stream == nil, link != .unavailable else { return }
        generation += 1
        let current = generation
        stream = Task { [weak self] in await self?.follow(current) }
        setLink(.connecting)
        refresh()
    }

    /// Lets go of the live stream; the last journal stays on screen.
    package func pause() {
        stream?.cancel()
        stream = nil
        reading?.cancel()
        reading = nil
        stale = false
        if link != .unavailable { setLink(.paused) }
    }

    package func refresh() {
        guard stream != nil else { return }
        stale = true
        guard reading == nil else { return }
        reading = Task { [weak self] in await self?.catchUp() }
    }

    func activity(_ event: AgentActivityEvent) {
        guard event.serverID == target.serverID, event.agentID == target.agentID, event.runID == target.runID
        else { return }
        refresh()
    }

    private func catchUp() async {
        var retried = false
        while stale, !Task.isCancelled {
            stale = false
            do {
                let result: AgentExecutionJournalResult = try await client.query(
                    "agent.executionJournal", input: target)
                guard !Task.isCancelled else { return }
                reads += 1
                apply(result)
            } catch {
                guard !Task.isCancelled else { return }
                print("Turn journal read failed", error.localizedDescription)
                if !readFailed {
                    readFailed = true
                    changed()
                }
                guard !retried else { break }
                retried = true
                do { try await Task.sleep(for: .seconds(1)) } catch { return }
                stale = true
            }
        }
        if !Task.isCancelled { reading = nil }
    }

    private func apply(_ result: AgentExecutionJournalResult) {
        switch result {
        case .available(let agentID, let next):
            guard agentID == target.agentID else { return markFailed() }
            let recovered = readFailed || missing
            readFailed = false
            missing = false
            guard next != journal || recovered else { return }
            journal = next
            steps = next.steps
        case .missing(let agentID, let runID):
            guard agentID == target.agentID, runID == target.runID else { return markFailed() }
            guard !missing else { return }
            missing = true
        }
        changed()
    }

    private func markFailed() {
        readFailed = true
        changed()
    }

    private func follow(_ current: Int) async {
        var attempt = 0
        while !Task.isCancelled {
            let startedAt = Date()
            var failure: Error?
            do {
                let changes: AsyncThrowingStream<AgentExecutionJournalChange, Error> = client.subscribe(
                    RealtimeStream.agentExecutionJournal.path, input: target,
                    onConnected: { [weak self] in await self?.connected(current) },
                    onDisconnected: { [weak self] in await self?.disconnected(current) })
                for try await change in changes where change.agentID == target.agentID && change.runID == target.runID {
                    refresh()
                }
            } catch {
                failure = error
            }
            guard !Task.isCancelled else { return }
            disconnected(current)
            let end = RealtimeStreamEnd(error: failure)
            if end == .refused(.membershipLost) || end == .refused(.roleRequired) {
                stream = nil
                setLink(.unavailable)
                return
            }
            if Date().timeIntervalSince(startedAt) >= RealtimeStreamRestarts.stableInterval { attempt = 0 }
            do {
                try await Task.sleep(for: RetryBackoff.delay(attempt: attempt))
                if end == .unauthorized { try await reauthenticate() }
            } catch {
                if Task.isCancelled { return }
                print("Turn journal reconnect failed", error.localizedDescription)
            }
            attempt += 1
        }
    }

    private func connected(_ current: Int) {
        guard stream != nil, current == generation else { return }
        setLink(.live)
        refresh()
    }

    private func disconnected(_ current: Int) {
        guard stream != nil, current == generation, link == .live else { return }
        setLink(.reconnecting)
    }

    private func setLink(_ next: Link) {
        guard next != link else { return }
        link = next
        changed()
    }
}

extension Conversation {
    /// Runs engaged in the selected chat, earliest first.
    package var engagedRuns: [ChatEngagement] { engagements.active.sorted { $0.startedAt < $1.startedAt } }

    package func followTurn(_ engagement: ChatEngagement) -> TurnFollow? {
        guard let server, engagement.chatID == chatID, engagements.active.contains(engagement) else { return nil }
        return follow(AgentRunTarget(agentID: engagement.agentID, runID: engagement.runID, serverID: server.id))
    }

    /// Resolve the posted message again after the menu closes. A reply can outlive its engagement.
    package func followTurn(messageID: String) -> TurnFollow? {
        guard let message = messages?.first(where: { $0.id == messageID }),
            message.serverID == server?.id, message.chatID == chatID,
            case .agent(let agentID, _) = message.author, let runID = message.runID, !runID.isEmpty
        else { return nil }
        return follow(AgentRunTarget(agentID: agentID, runID: runID, serverID: message.serverID))
    }

    private func follow(_ target: AgentRunTarget) -> TurnFollow {
        turn?.pause()
        let follow = TurnFollow(target,
            client: client, reauthenticate: { [auth] in try await auth.refreshAfterUnauthorized() })
        turn = follow
        follow.resume()
        return follow
    }

    package func stopFollowingTurn(_ follow: TurnFollow) {
        follow.pause()
        if turn === follow { turn = nil }
    }

    package func agentName(_ id: String) -> String? {
        sidebar.agents.first { $0.id == id }?.displayName
    }
}
