import Foundation
import HausModels
import HausTransport

@MainActor package final class Conversation {
    package enum Connection { case starting, live, reconnecting, stopped }
    package struct Draft {
        package var text = ""
        package var sending = false
        var retryNonce: String?
        package var failed: Bool { !sending && retryNonce != nil }
        package var canSend: Bool {
            !sending && !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        }
    }

    package private(set) var server: ServerSummary?
    package private(set) var viewerID: String?
    package private(set) var chats: [ChatSummary] = []
    package private(set) var tabs = Tabs()
    package var selected: ChatSummary? {
        guard let id = tabs.current?.id else { return nil }
        return chats.first { $0.id == id }
    }
    package private(set) var connection = Connection.starting
    package var readFailed: Bool { transcriptFailed || listFailed || markerFailed }
    package var changed: () -> Void = {}
    package var draft: Draft { selected.flatMap { drafts[$0.id] } ?? Draft() }
    package var isReading: Bool { read != nil }
    package var messages: [ChatMessage]? {
        selected.flatMap { transcripts.page(.chat($0.id))?.messages }
    }

    package let sidebar: Sidebar
    let client: TRPCClient
    let auth: NativeAuthClient
    var restarts = RealtimeStreamRestarts()
    private var transcripts = TranscriptStore()
    private var drafts: [String: Draft] = [:]
    private var read: Task<Void, Never>?
    private var transcriptFailed = false
    private var listFailed = false
    private var listing: Task<Void, Never>?
    private var listDirty = false
    private var ledger = ChatReadLedger()
    private var focused = false
    private var markerFailed = false

    package init(port: UInt16, preferences: UserDefaults = .standard) {
        let origin = URL(string: "http://127.0.0.1:\(port)")!
        let auth = NativeAuthClient(
            serverOrigin: origin, development: true, credentialStore: InMemoryNativeCredentialStore())
        self.auth = auth
        client = TRPCClient(
            config: AppConfig(serverOrigin: origin, productVersion: "0.0.0"),
            sessionTokenProvider: ClosureSessionTokenProvider { try await auth.readAccessToken() },
            decoder: HausJSON.decoder())
        sidebar = Sidebar(client, preferences: preferences)
        sidebar.changed = { [weak self] in self?.changed() }
    }

    package func start() async {
        connection = .starting
        changed()
        do {
            let session = try await auth.createDevelopmentSession()
            let server: ServerSummary = try await client.mutation("server.developmentBootstrap")
            let scope = ServerScopeInput(serverID: server.id)
            let available = try await activeChats(scope)
            if self.server?.id != server.id || viewerID != session.user.id { clearSession() }
            viewerID = session.user.id
            self.server = server
            sidebar.start(server: server.id, viewer: session.user.id)
            sidebar.reconcile(available)
            chats = available
            listFailed = false
            tabs.reconcile(chats.map(\.id))
            didSelect()
            restarts = RealtimeStreamRestarts()
            try await listen(scope)
        } catch {
            if (error as? TRPCError)?.realtimeRefusal == .membershipLost { clearSession() }
            print("Local Haus connection failed", error.localizedDescription)
        }
        listing?.cancel()
        listing = nil
        connection = .stopped
        changed()
    }

    private func clearSession() {
        read?.cancel()
        read = nil
        server = nil
        viewerID = nil
        tabs = Tabs()
        chats = []
        sidebar.reset()
        transcripts = TranscriptStore()
        ledger = ChatReadLedger()
        drafts = [:]
    }

    package func navigate(_ action: Navigation) {
        let previous = tabs.current?.id
        tabs.navigate(action)
        if tabs.current?.id != previous { didSelect() } else { changed() }
    }

    private func didSelect() {
        focused = false
        markerFailed = false
        transcriptFailed = false
        loadMessages()
        changed()
    }

    package func refresh() {
        sidebar.refresh()
        refreshChats()
        loadMessages()
        acknowledge()
    }

    func loadMessages() {
        guard let chat = selected else { return }
        read?.cancel()
        read = Task {
            do {
                let page: ChatMessagePage = try await client.query(
                    "chat.messages", input: ChatScopeInput(chatID: chat.id, serverID: chat.serverID))
                try Task.checkCancellation()
                transcripts.write(page, to: .chat(chat.id), as: .replace)
                transcriptFailed = false
            } catch {
                guard !Task.isCancelled else { return }
                transcriptFailed = true
                print("Read failed", error.localizedDescription)
            }
            read = nil
            changed()
        }
    }

    package func edit(_ text: String) {
        guard let chat = selected, !draft.sending, draft.text != text else { return }
        let previous = draft
        drafts[chat.id] = Draft(text: text)
        if previous.failed || previous.canSend != draft.canSend { changed() }
    }

    package func send() {
        guard let chat = selected, !chat.isReadOnly, draft.canSend else { return }
        let sender = viewerID
        let nonce = draft.retryNonce ?? UUID().uuidString
        let input = ChatSendInput(serverId: chat.serverID, chatId: chat.id, content: draft.text, nonce: nonce)
        drafts[chat.id]?.sending = true
        changed()
        Task {
            do {
                let _: SendReceipt = try await IdempotentRetry.run { [client] in
                    try await client.mutation("chat.send", input: input)
                }
                guard server?.id == chat.serverID, viewerID == sender else { return }
                drafts[chat.id] = nil
                if selected?.id == chat.id { loadMessages() }
            } catch {
                guard server?.id == chat.serverID, viewerID == sender else { return }
                drafts[chat.id]?.sending = false
                drafts[chat.id]?.retryNonce = nonce
                print("Send failed", error.localizedDescription)
            }
            changed()
        }
    }

    private func activeChats(_ scope: ServerScopeInput) async throws -> [ChatSummary] {
        let chats: [ChatSummary] = try await client.query("chat.list", input: scope)
        try Task.checkCancellation()
        let available = chats.filter {
            $0.archivedAt == nil && ($0.kind == .channel || ($0.captainID != nil && !$0.peerAgentRetired))
        }
        guard let all = available.first(where: \.isAll) else { throw MissingAll() }
        return [all] + available.filter { !$0.isAll }
    }

    func refreshChats(readChatID: String? = nil) {
        guard let server else { return }
        if let readChatID, listing == nil, !listFailed,
            chats.first(where: { $0.id == readChatID })?.unreadCount == 0
        {
            return
        }
        listDirty = true
        guard listing == nil else { return }
        listing = Task {
            while listDirty && !Task.isCancelled {
                listDirty = false
                do {
                    let latest = try await activeChats(ServerScopeInput(serverID: server.id))
                    guard listFailed || chats != latest else { continue }
                    let previous = tabs.current?.id
                    chats = latest
                    sidebar.reconcile(latest)
                    listFailed = false
                    tabs.reconcile(latest.map(\.id))
                    if tabs.current?.id != previous { didSelect() } else { changed() }
                } catch {
                    guard !Task.isCancelled else { return }
                    listFailed = true
                    print("Channel list failed", error.localizedDescription)
                    changed()
                }
            }
            if !Task.isCancelled { listing = nil }
        }
    }

    package func visible(chatID: String, sequence: Int, focused: Bool) {
        guard let chat = selected, chat.id == chatID else { return }
        let wasFocused = self.focused
        self.focused = focused && sequence > 0
        guard self.focused else { return }
        let scope = ChatReadScope(serverID: chat.serverID, chatID: chatID)
        let previous = ledger.visibleHighWater(scope)
        let current = ledger.observeVisible(scope, sequence: sequence)
        if !wasFocused || current != previous { acknowledge() }
    }

    private func acknowledge() {
        guard let chat = selected, focused else { return }
        let reader = viewerID
        Task {
            let scope = ChatReadScope(serverID: chat.serverID, chatID: chat.id)
            guard server?.id == chat.serverID, selected?.id == chat.id, viewerID == reader,
                let request = ledger.pendingAcknowledgement(scope, foregrounded: focused),
                ledger.begin(request)
            else { return }
            do {
                let receipt: ChatReadReceipt = try await client.mutation(
                    "chat.markRead",
                    input: ChatReadInput(chatID: chat.id, sequence: request.sequence, serverID: chat.serverID)
                )
                guard server?.id == chat.serverID, viewerID == reader else { return }
                ledger.succeed(request, sequence: receipt.sequence)
                guard selected?.id == chat.id else { return }
                if markerFailed {
                    markerFailed = false
                    changed()
                }
                if let latest = ledger.visibleHighWater(scope), latest > request.sequence { acknowledge() }
            } catch {
                guard server?.id == chat.serverID, viewerID == reader else { return }
                ledger.fail(request)
                print("Mark read failed", error.localizedDescription)
                if selected?.id == chat.id {
                    markerFailed = true
                    changed()
                }
            }
        }
    }

    func streamChanged(_ stream: RealtimeStream, connected: Bool) {
        if connected { _ = restarts.connected(stream, at: Date()) }
        if stream == .messageCreated {
            connection = connected ? .live : .reconnecting
            if connected { refresh() }
            changed()
        } else if connected {
            refreshChats()
        }
    }

    private struct MissingAll: Error {}
}
