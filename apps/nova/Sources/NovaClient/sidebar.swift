import Foundation
import HausAppModel
import HausModels
import HausTransport

extension ChatSummary {
    package var sidebarTitle: String {
        if kind == .captain { return peerAgentDisplayName ?? id }
        return "#" + (name ?? id)
    }
}

@MainActor package final class Sidebar {
    package enum Row {
        case chat(ChatSummary)
        case captains, tasks
        case task(TaskRecord)
        case folder(HomeSidebar.CaptainGroups.Folder)

        package var chat: ChatSummary? {
            if case .chat(let chat) = self { return chat }
            return nil
        }

        package var destination: Destination? {
            switch self {
            case .chat(let chat): .chat(chat.id)
            case .task(let task): .task(task.id)
            default: nil
            }
        }

        package var title: String {
            switch self {
            case .chat(let chat): chat.sidebarTitle
            case .captains: "Captains"
            case .tasks: "Tasks"
            case .task(let task): task.title
            case .folder(let folder): folder.name
            }
        }
    }

    private let scope: ServerScope
    package private(set) var tasks: [TaskRecord] = []
    private let client: TRPCClient
    private let organization: CaptainOrganizationModel
    private let unread: SidebarUnread
    private let preferences: UserDefaults
    private var prefix = ""
    package private(set) var agents: [AgentSummary] = []
    package private(set) var viewerAvatar: String?
    private var chats: [ChatSummary] = []
    private var projects: [String] = []
    private var captains: [String] = []
    private var folded: Set<String> = []
    private var reading: Task<Void, Never>?
    private var saving = false
    package private(set) var lifted: String?
    package private(set) var rows: [Row] = []
    package var folders: CaptainFolders? { organization.folders }
    package var canFile: Bool { folders != nil && !saving }
    var changed: () -> Void = {}

    init(_ client: TRPCClient, scope: ServerScope, preferences: UserDefaults) {
        self.scope = scope
        self.client = client
        self.preferences = preferences
        organization = CaptainOrganizationModel(client: client, scope: scope)
        unread = SidebarUnread(client, scope: scope)
        unread.landed = { [weak self] in self?.changed() }
    }

    /// The badge count for a row: the chat list for Projects and Captains, unread previews for Tasks.
    package func unreadCount(_ row: Row) -> Int {
        switch row {
        case .chat(let chat): chat.unreadCount
        case .task(let task): task.chatID.flatMap { unread.byChat[$0] } ?? 0
        default: 0
        }
    }

    /// Rereads Task unread counts. Call on Task chat messages and reads, which skip `chat.list`.
    package func refreshUnread() { unread.refresh() }

    func start(server: String, viewer: String) {
        prefix = "sidebar.\(server).\(viewer)."
        folded = Set(preferences.stringArray(forKey: prefix + "folded") ?? [])
    }

    func reset() {
        reading?.cancel()
        tasks = []
        unread.reset()
        organization.reset()
        agents = []
        viewerAvatar = nil
        lifted = nil
        reconcile([])
    }

    package func refresh() {
        guard let ticket = scope.ticket, !saving else { return }
        unread.refresh()
        reading?.cancel()
        reading = Task {
            async let member: Void = readViewer()
            async let folders: Void = organization.refresh()
            do {
                let list: [AgentSummary] = try await client.query(
                    "agent.list", input: ServerScopeInput(serverID: ticket.serverID))
                try Task.checkCancellation()
                guard scope.isCurrent(ticket) else { return }
                agents = list
            } catch {
                guard !Task.isCancelled else { return }
                print("Captain list failed", error.localizedDescription)
            }
            await folders
            await member
            guard !Task.isCancelled, scope.isCurrent(ticket) else { return }
            reconcile(chats)
            changed()
        }
    }

    private func readViewer() async {
        guard let ticket = scope.ticket else { return }
        do {
            let roster: MemberList = try await client.query("member.list", input: ServerScopeInput(serverID: ticket.serverID))
            guard !Task.isCancelled, scope.isCurrent(ticket) else { return }
            viewerAvatar = roster.members.first { $0.userID == roster.viewerUserID }?.avatarURL
        } catch {
            if !Task.isCancelled { print("Account photo lookup failed", error.localizedDescription) }
        }
    }

    func reconcile(_ available: [ChatSummary]) {
        chats = available
        let ids = available.filter { $0.kind == .channel && !$0.isAll }.map(\.id)
        let live = Set(available.compactMap(\.captainID))
        let visible = agents.map(\.id).filter { live.contains($0) }
        if let lifted, !available.contains(where: { $0.id == lifted }) { self.lifted = nil }
        projects = ordered(ids, key: "projects", preview: projects)
        captains = ordered(visible, key: "captains", preview: captains)
        rebuildRows()
    }

    private func ordered(_ ids: [String], key: String, preview: [String]) -> [String] {
        let saved = lifted == nil ? preferences.stringArray(forKey: prefix + key) ?? [] : preview
        var remaining = Set(ids)
        return saved.filter { remaining.remove($0) != nil } + ids.filter { remaining.contains($0) }
    }

    private func rebuildRows() {
        let byID = Dictionary(uniqueKeysWithValues: chats.map { ($0.id, $0) })
        let byAgent = Dictionary(
            uniqueKeysWithValues: chats.compactMap { chat in
                chat.captainID.map { ($0, chat) }
            })
        rows = chats.filter(\.isAll).map(Row.chat)
        rows += projects.compactMap { byID[$0].map(Row.chat) }
        appendCaptains(byAgent)
        if !tasks.isEmpty {
            rows.append(.tasks)
            if !folded.contains("tasks") { rows += tasks.map(Row.task) }
        }
    }

    func showTasks(_ active: [TaskRecord]) {
        if Set(active.map(\.id)) != Set(tasks.map(\.id)) { unread.refresh() }
        tasks = active
        rebuildRows()
    }

    private func appendCaptains(_ byAgent: [String: ChatSummary]) {
        rows.append(.captains)
        guard !folded.contains("captains") else { return }
        let groups = HomeSidebar.captainGroups(agentIDs: captains, folders: folders)
        rows += groups.loose.compactMap { byAgent[$0].map(Row.chat) }
        for folder in groups.folders {
            rows.append(.folder(folder))
            guard !folded.contains(folder.id) else { continue }
            rows += folder.agentIDs.compactMap { byAgent[$0].map(Row.chat) }
        }
    }

    package func isFolded(_ id: String) -> Bool { folded.contains(id) }

    package func toggle(_ id: String) {
        if !folded.insert(id).inserted { folded.remove(id) }
        preferences.set(Array(folded), forKey: prefix + "folded")
        lifted = nil
        reconcile(chats)
        changed()
    }

    package func lift(_ chat: ChatSummary) {
        guard !chat.isAll, lifted == nil else { return }
        lifted = chat.id
        changed()
    }

    package func move(_ step: Int) {
        guard let lifted, let index = rows.firstIndex(where: { $0.chat?.id == lifted }),
            rows.indices.contains(index + step),
            let source = rows[index].chat, let other = rows[index + step].chat,
            !other.isAll, source.kind == other.kind
        else { return }
        if let a = source.captainID, let b = other.captainID,
            let i = captains.firstIndex(of: a), let j = captains.firstIndex(of: b)
        {
            captains.swapAt(i, j)
        } else if let i = projects.firstIndex(of: source.id), let j = projects.firstIndex(of: other.id) {
            projects.swapAt(i, j)
        }
        rebuildRows()
        changed()
    }

    package func drop(save: Bool) {
        guard let lifted else { return }
        if save, let chat = chats.first(where: { $0.id == lifted }) {
            if chat.kind == .captain {
                preferences.set(captains, forKey: prefix + "captains")
            } else {
                preferences.set(projects, forKey: prefix + "projects")
            }
        }
        self.lifted = nil
        reconcile(chats)
        changed()
    }

    package enum Filing {
        case create(String, agent: String?)
        case rename(String, name: String)
        case delete(String)
        case move(String, folder: String?)
    }

    package func file(_ action: Filing) async throws {
        guard canFile, let ticket = scope.ticket else { throw ServerScopeError.serverUnavailable }
        saving = true
        defer { saving = false }
        switch action {
        case .create(let name, let agent): try await organization.createFolder(named: name, filing: agent)
        case .rename(let id, let name): try await organization.renameFolder(id, to: name)
        case .delete(let id): try await organization.deleteFolder(id)
        case .move(let agent, let folder): try await organization.moveCaptain(agent, to: folder)
        }
        guard scope.isCurrent(ticket) else { return }
        rebuildRows()
        changed()
    }
}
