import Foundation
import HausAppModel
import HausModels
import HausTransport

@MainActor package final class Conversation {
    package enum Connection { case starting, live, reconnecting, stopped }

    package private(set) var server: ServerSummary?
    package private(set) var viewerID: String?
    package private(set) var chats: [ChatSummary] = []
    package internal(set) var tabs = Tabs()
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
    package var readFailed: Bool { transcript.readFailed || listFailed || markerFailed }
    package var workspaceReady: (() -> Void)?
    package var changed: () -> Void = {}
    package var notifier: MessageNotifier?
    package var isReading: Bool { transcript.isReading }
    package var messages: [ChatMessage]? { transcript.messages }
    package var isBrowsingHistory: Bool { transcript.isBrowsingHistory }
    package var messageActionError: String? {
        if transcript.jumpFailed { return "Couldn’t open the original message." }
        return chatID.flatMap { reactionErrors[$0] }
    }

    package let sidebar: Sidebar
    package let home: Home
    package let sections: Sections
    package let projects: Projects
    var openingChat: (id: String, newTab: Bool)?
    let scope = ServerScope()
    weak var openBoard: IssueDesk?
    var listingTasks: Task<Void, Never>?
    let client: TRPCClient
    let auth: NativeAuthClient
    let serverOrigin: URL
    var mediaCache: AttachmentFileCache?
    var restarts = RealtimeStreamRestarts()
    let transcript: ChatTranscript
    var engagements = ChatActivity()
    var engagementStream: Task<Void, Never>?
    var engagementExpiry: Task<Void, Never>?
    package internal(set) var turn: TurnFollow?
    var drafts = ChatDrafts()
    var mentionOptionsByChat: [String: [MentionOption]] = [:]
    var mentionRead: Task<Void, Never>?
    var pendingReactions: [(key: ReactionWrite, adding: Bool)] = []
    var reactionErrors: [String: String] = [:]
    let attachmentStaging = DraftAttachmentStaging()
    var attachmentImport: Task<Void, Never>?
    private var listFailed = false
    private var listing: Task<Void, Never>?
    private var listDirty = false
    var ledger = ChatReadLedger()
    var focused = false
    var markerFailed = false

    package init(port: UInt16, preferences: UserDefaults = .standard) {
        let origin = URL(string: "http://127.0.0.1:\(port)")!
        serverOrigin = origin
        let auth = NativeAuthClient(
            serverOrigin: origin, development: true, credentialStore: InMemoryNativeCredentialStore())
        self.auth = auth
        let client = TRPCClient(
            config: AppConfig(serverOrigin: origin, productVersion: "0.0.0"),
            sessionTokenProvider: ClosureSessionTokenProvider { try await auth.readAccessToken() },
            decoder: HausJSON.decoder())
        self.client = client
        transcript = ChatTranscript(
            readPage: { input in try await client.query("chat.messages", input: input) },
            readEntity: { input in try await client.query("chat.message", input: input) })
        sidebar = Sidebar(client, scope: scope, preferences: preferences)
        home = Home(client, scope: scope)
        sections = Sections(client, scope: scope)
        projects = Projects(client, scope: scope)
        projects.changed = { [weak self] in self?.changed() }
        projects.lifecycleChanged = { [weak self] in self?.refreshChats() }
        sections.changed = { [weak self] in self?.changed() }
        home.changed = { [weak self] in self?.changed() }
        sidebar.changed = { [weak self] in self?.changed() }
        transcript.changed = { [weak self] in self?.changed() }
        transcript.didReadPage = { [weak self] input, messages, displayedThrough in
            guard let self, scope.isActive(input.serverID), let viewerID else { return }
            attachmentStaging.trash(drafts.reconcile(messages, in: input, viewerID: viewerID, displayedThrough: displayedThrough))
            releaseEngagements(in: input, messages: messages.filter { $0.sequence <= displayedThrough })
        }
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
        selectEngagements(nil)
        connection = .stopped
        changed()
    }

    private func clearSession() {
        server = nil
        viewerID = nil
        mediaCache = nil
        tabs = Tabs()
        chats = []
        scope.activate(nil)
        sidebar.reset()
        home.reset()
        projects.reset()
        openingChat = nil
        sections.show(nil, chats: [])
        listingTasks?.cancel()
        transcript.reset()
        selectEngagements(nil)
        turn?.pause()
        turn = nil
        ledger = ChatReadLedger()
        attachmentStaging.trash(drafts.retainedAttachments)
        attachmentImport = nil
        drafts = ChatDrafts()
        mentionRead?.cancel()
        mentionRead = nil
        mentionOptionsByChat = [:]
        pendingReactions = []
        reactionErrors = [:]
    }

    package func navigate(_ action: Navigation) {
        let previous = destination
        tabs.navigate(action)
        if destination != previous { didSelect() } else { changed() }
    }

    package var availablePages: [Destination] {
        let pages: [Destination] = [.home, .newTab] + Section.allCases.map(Destination.section)
        return pages + chats.map { .chat($0.id) } + sidebar.tasks.map { .task($0.id) }
    }

    func reconcileTabs() {
        let previous = destination
        tabs.reconcile(availablePages)
        if previous != nil && previous != destination { didSelect() } else { changed() }
    }

    func didSelect() {
        focused = false
        markerFailed = false
        let input = chatID.flatMap { chatID in server.map { ChatScopeInput(chatID: chatID, serverID: $0.id) } }
        transcript.select(input)
        selectEngagements(input)
        refreshMentionOptions()
        refreshSection()
        changed()
    }

    package func refresh() {
        sidebar.refresh()
        refreshTasks()
        refreshChats()
        refreshMentionOptions()
        refreshSection()
        loadMessages()
        acknowledge()
        turn?.refresh()
    }

    private func refreshSection() {
        if destination == .home { home.refresh(chats: chats) }
        let section: Section? = if case .section(let section) = destination { section } else { nil }
        sections.show(section, chats: chats)
    }

    @discardableResult func loadMessages() -> Task<Void, Never>? {
        transcript.refresh()
    }

    package func jumpToMessage(_ messageID: String) { transcript.jumpToMessage(messageID) }
    package func takeMessageJump() -> String? { transcript.takeJump() }
    package func showLatestMessages() { transcript.showLatest() }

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
                    openListedChat()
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
        } else if connected, stream == .chatRead || stream == .chatLifecycle {
            if stream == .chatRead { sidebar.refreshUnread() }
            refreshChats()
        } else if connected, stream == .decisionChanged {
            if sections.current == .inbox { reloadSection() }
        } else if connected, stream == .messageReactionUpdated || stream == .claimChanged {
            loadMessages()
        } else if connected, stream == .taskCreated || stream == .taskUpdated {
            refreshTasks()
        }
    }

    private struct MissingAll: Error {}
}
