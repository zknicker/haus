import Foundation
import HausAppModel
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
    package var destination: Destination? { tabs.current?.destination }
    package var chatID: String? { selected?.id ?? selectedTask?.chatID }
    package var selectedTask: TaskRecord? {
        guard case .task(let id) = destination else { return nil }
        return sidebar.tasks.first { $0.id == id }
    }
    package var selected: ChatSummary? {
        guard case .chat(let id) = destination else { return nil }
        return chats.first { $0.id == id }
    }
    package private(set) var connection = Connection.starting
    package var readFailed: Bool { transcriptFailed || listFailed || markerFailed }
    package var changed: () -> Void = {}
    package var draft: Draft { chatID.flatMap { drafts[$0] } ?? Draft() }
    package var isReading: Bool { read != nil }
    package var messages: [ChatMessage]? {
        chatID.flatMap { transcripts.page(.chat($0))?.messages }
    }

    package let sidebar: Sidebar
    package let home: Home
    package let sections: Sections
    let scope = ServerScope()
    var listingTasks: Task<Void, Never>?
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
    var ledger = ChatReadLedger()
    var focused = false
    var markerFailed = false

    package init(port: UInt16, preferences: UserDefaults = .standard) {
        let origin = URL(string: "http://127.0.0.1:\(port)")!
        let auth = NativeAuthClient(
            serverOrigin: origin, development: true, credentialStore: InMemoryNativeCredentialStore())
        self.auth = auth
        client = TRPCClient(
            config: AppConfig(serverOrigin: origin, productVersion: "0.0.0"),
            sessionTokenProvider: ClosureSessionTokenProvider { try await auth.readAccessToken() },
            decoder: HausJSON.decoder())
        sidebar = Sidebar(client, scope: scope, preferences: preferences)
        home = Home(client, scope: scope)
        sections = Sections(client, scope: scope)
        sections.changed = { [weak self] in self?.changed() }
        home.changed = { [weak self] in self?.changed() }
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
            self.scope.activate(server.id)
            sidebar.start(server: server.id, viewer: session.user.id)
            sidebar.reconcile(available)
            chats = available
            listFailed = false
            reconcileTabs()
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
        scope.activate(nil)
        sidebar.reset()
        home.reset()
        sections.show(nil, chats: [])
        listingTasks?.cancel()
        transcripts = TranscriptStore()
        ledger = ChatReadLedger()
        drafts = [:]
    }

    package func navigate(_ action: Navigation) {
        let previous = destination
        tabs.navigate(action)
        if destination != previous { didSelect() } else { changed() }
    }

    package var availablePages: [Destination] {
        let pages: [Destination] = [.home] + Section.allCases.map(Destination.section)
        return pages + chats.map { .chat($0.id) } + sidebar.tasks.map { .task($0.id) }
    }

    func reconcileTabs() {
        let previous = destination
        tabs.reconcile(availablePages)
        if previous != nil && previous != destination { didSelect() } else { changed() }
    }

    private func didSelect() {
        focused = false
        markerFailed = false
        transcriptFailed = false
        refreshPage()
        changed()
    }

    package func refresh() {
        sidebar.refresh()
        refreshTasks()
        refreshChats()
        refreshPage()
        acknowledge()
    }

    private func refreshPage() {
        if destination == .home { home.refresh(chats: chats) }
        let section: Section? = if case .section(let section) = destination { section } else { nil }
        sections.show(section, chats: chats)
        loadMessages()
    }

    func loadMessages() {
        read?.cancel()
        read = nil
        guard let chatID, let serverID = server?.id else { return }
        read = Task {
            do {
                let page: ChatMessagePage = try await client.query(
                    "chat.messages", input: ChatScopeInput(chatID: chatID, serverID: serverID))
                try Task.checkCancellation()
                transcripts.write(page, to: .chat(chatID), as: .replace)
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
        guard let chatID, !draft.sending, draft.text != text else { return }
        let previous = draft
        drafts[chatID] = Draft(text: text)
        if previous.failed || previous.canSend != draft.canSend { changed() }
    }

    package func send() {
        guard let chatID, let serverID = server?.id, selected?.isReadOnly != true, draft.canSend else {
            return
        }
        let sender = viewerID
        let nonce = draft.retryNonce ?? UUID().uuidString
        let input = ChatSendInput(serverId: serverID, chatId: chatID, content: draft.text, nonce: nonce)
        drafts[chatID]?.sending = true
        changed()
        Task {
            do {
                let _: SendReceipt = try await IdempotentRetry.run { [client] in
                    try await client.mutation("chat.send", input: input)
                }
                guard server?.id == serverID, viewerID == sender else { return }
                drafts[chatID] = nil
                if self.chatID == chatID { loadMessages() }
            } catch {
                guard server?.id == serverID, viewerID == sender else { return }
                drafts[chatID]?.sending = false
                drafts[chatID]?.retryNonce = nonce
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
                    let membershipChanged = chats.map(\.id) != latest.map(\.id)
                    chats = latest
                    sidebar.reconcile(latest)
                    listFailed = false
                    reconcileTabs()
                    if destination == .home && membershipChanged { home.refresh(chats: chats) }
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

    func streamChanged(_ stream: RealtimeStream, connected: Bool) {
        if connected { _ = restarts.connected(stream, at: Date()) }
        if stream == .messageCreated {
            connection = connected ? .live : .reconnecting
            if connected { refresh() }
            changed()
        } else if connected, stream == .chatRead {
            refreshChats()
        } else if connected {
            refreshTasks()
        }
    }

    private struct MissingAll: Error {}
}
