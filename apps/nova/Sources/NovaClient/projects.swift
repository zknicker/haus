import Foundation
import HausAppModel
import HausModels
import HausTransport

/// Project lifecycle writes and the archived Projects a person opens on purpose.
/// The Server owns every record; this keeps only what the archive panel shows.
@MainActor package final class Projects {
    package enum History: Equatable {
        case reading
        case read([ChatMessage])
        case failed
    }

    private let client: TRPCClient
    private let scope: ServerScope
    private var listing: Task<Void, Never>?
    private var reads: [String: Task<Void, Never>] = [:]
    package private(set) var archived: [ChatSummary]?
    package private(set) var listFailed = false
    package private(set) var histories: [String: History] = [:]
    package private(set) var pending: Set<String> = []
    var changed: () -> Void = {}
    var lifecycleChanged: () -> Void = {}
    /// The open archive panel redraws from this; the page redraws from `changed`.
    package var onUpdate: (() -> Void)?

    private func notify() {
        changed()
        onUpdate?()
    }

    init(_ client: TRPCClient, scope: ServerScope) {
        self.client = client
        self.scope = scope
    }

    func reset() {
        listing?.cancel()
        reads.values.forEach { $0.cancel() }
        reads = [:]
        archived = nil
        listFailed = false
        histories = [:]
        pending = []
    }

    package func create(named name: String) async throws -> ChatSummary {
        guard let ticket = scope.ticket else { throw ServerScopeError.serverUnavailable }
        let created: CreatedProjectResult = try await client.mutation(
            "project.create", input: CreateChannelInput(name: name, serverID: ticket.serverID))
        guard scope.isCurrent(ticket) else { throw CancellationError() }
        lifecycleChanged()
        return created.chat
    }

    package func archive(_ chat: ChatSummary) async throws {
        try await lifecycle("chat.archiveChannel", chat)
        if archived != nil { loadArchived() }
    }

    package func restore(_ chat: ChatSummary) async throws {
        try await lifecycle("chat.unarchiveChannel", chat)
        reads.removeValue(forKey: chat.id)?.cancel()
        archived?.removeAll { $0.id == chat.id }
        histories[chat.id] = nil
        notify()
    }

    package func loadArchived() {
        guard let ticket = scope.ticket else { return }
        listing?.cancel()
        histories = histories.filter { $0.value != .failed }
        listing = Task {
            do {
                let chats: [ChatSummary] = try await client.query(
                    "chat.listArchived", input: ServerScopeInput(serverID: ticket.serverID))
                try Task.checkCancellation()
                guard scope.isCurrent(ticket) else { return }
                archived = chats.filter { $0.kind == .channel && !$0.isAll && $0.archivedAt != nil }
                    .sorted { ($0.archivedAt ?? .distantPast) > ($1.archivedAt ?? .distantPast) }
                listFailed = false
            } catch {
                guard !Task.isCancelled, scope.isCurrent(ticket) else { return }
                listFailed = true
                print("Archived Projects failed", error.localizedDescription)
            }
            notify()
        }
    }

    /// Reads the newest page of an archived Project. Archived history is read-only.
    package func readHistory(_ chatID: String) {
        guard let ticket = scope.ticket, archived?.contains(where: { $0.id == chatID }) == true,
            reads[chatID] == nil
        else { return }
        if histories[chatID] != nil { return }
        histories[chatID] = .reading
        reads[chatID] = Task {
            defer { reads[chatID] = nil }
            let request = MessagePageRequest(
                scope: ChatScopeInput(chatID: chatID, serverID: ticket.serverID), selector: .latest)
            do {
                let page: ChatMessagePage = try await client.query("chat.messages", input: request)
                try Task.checkCancellation()
                guard scope.isCurrent(ticket) else { return }
                histories[chatID] = .read(page.messages.sorted { $0.sequence < $1.sequence })
            } catch {
                guard !Task.isCancelled, scope.isCurrent(ticket) else { return }
                histories[chatID] = .failed
                print("Archived history failed", error.localizedDescription)
            }
            notify()
        }
    }

    private func lifecycle(_ procedure: String, _ chat: ChatSummary) async throws {
        guard let ticket = scope.ticket, chat.serverID == ticket.serverID, chat.kind == .channel, !chat.isAll
        else { throw ServerScopeError.serverUnavailable }
        guard pending.insert(chat.id).inserted else { throw ProjectError.inProgress }
        notify()
        defer {
            pending.remove(chat.id)
            notify()
        }
        let receipt: ChatChannelLifecycleReceipt = try await client.mutation(
            procedure, input: ChatScopeInput(chatID: chat.id, serverID: chat.serverID))
        guard scope.isCurrent(ticket) else { throw CancellationError() }
        guard receipt.chatID == chat.id else { throw ProjectError.invalidReceipt }
        lifecycleChanged()
    }
}

private enum ProjectError: LocalizedError {
    case inProgress, invalidReceipt

    var errorDescription: String? {
        switch self {
        case .inProgress: "A change to this Project is already in progress."
        case .invalidReceipt: "The Server returned a different Project. Refresh to check the change."
        }
    }
}

extension Conversation {
    package var canManageProjects: Bool { server.map { $0.role == .owner || $0.role == .admin } ?? false }

    /// Creates a Project and opens it in a new tab once the chat list carries it.
    package func createProject(named name: String) async throws {
        let chat = try await projects.create(named: name)
        openingChat = (chat.id, true)
        openListedChat()
    }

    package func restoreProject(_ chat: ChatSummary) async throws {
        try await projects.restore(chat)
    }

    func openListedChat() {
        guard let target = openingChat, chats.contains(where: { $0.id == target.id }) else { return }
        openingChat = nil
        navigate(target.newTab ? .open(.chat(target.id), background: false) : .go(.chat(target.id)))
    }
}
