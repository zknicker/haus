import HausModels

@MainActor final class ChatTranscript {
    private enum Read {
        case refresh
        case latest
        case around(String)

        var isNavigation: Bool {
            switch self {
            case .refresh: false
            case .latest, .around: true
            }
        }
    }

    private let readPage: (MessagePageRequest) async throws -> ChatMessagePage
    private let readEntity: (ChatMessageInput) async throws -> ChatMessageEntity
    private var selection: ChatScopeInput?
    private var task: Task<Void, Never>?
    private var requested: Read?
    private var dirtyMessages: Set<String> = []
    private var jump: String?
    private var store = TranscriptStore()
    private var anchors: [String: String] = [:]

    var changed: () -> Void = {}
    var didReadPage: (ChatScopeInput, [ChatMessage]) -> Void = { _, _ in }
    private(set) var readFailed = false
    private(set) var jumpFailed = false
    var isReading: Bool { task != nil }
    var isBrowsingHistory: Bool { selection.flatMap { anchors[$0.chatID] } != nil }
    var messages: [ChatMessage]? { selection.flatMap { store.page(.chat($0.chatID))?.messages } }

    init(
        readPage: @escaping (MessagePageRequest) async throws -> ChatMessagePage,
        readEntity: @escaping (ChatMessageInput) async throws -> ChatMessageEntity
    ) {
        self.readPage = readPage
        self.readEntity = readEntity
    }

    @discardableResult
    func select(_ input: ChatScopeInput?) -> Task<Void, Never>? {
        task?.cancel()
        task = nil
        requested = nil
        dirtyMessages = []
        jump = nil
        jumpFailed = false
        readFailed = false
        selection = input
        return refresh()
    }

    func reset() {
        select(nil)
        store = TranscriptStore()
        anchors = [:]
    }

    func contains(_ id: String) -> Bool {
        guard let selection else { return false }
        return store.lists[.chat(selection.chatID)]?.contains(id) == true
    }

    @discardableResult
    func refresh() -> Task<Void, Never>? {
        enqueue(requested ?? .refresh)
    }

    @discardableResult
    func refreshMessage(_ id: String) -> Task<Void, Never>? {
        guard contains(id) || task != nil else { return nil }
        dirtyMessages.insert(id)
        return drain()
    }

    @discardableResult
    func jumpToMessage(_ id: String) -> Task<Void, Never>? {
        jumpFailed = false
        if contains(id), task == nil {
            jump = id
            changed()
            return nil
        }
        return enqueue(.around(id))
    }

    func showLatest() {
        jumpFailed = false
        enqueue(.latest)
    }

    func takeJump() -> String? {
        defer { jump = nil }
        return jump
    }

    @discardableResult
    private func enqueue(_ request: Read) -> Task<Void, Never>? {
        requested = request
        return drain()
    }

    private func drain() -> Task<Void, Never>? {
        guard let selection else { return nil }
        if let task { return task }
        let task = Task {
            while !Task.isCancelled {
                if let read = requested {
                    requested = nil
                    await load(read, in: selection)
                } else if let id = dirtyMessages.popFirst() {
                    if contains(id) { await loadEntity(id, in: selection) }
                } else {
                    break
                }
            }
            guard !Task.isCancelled else { return }
            self.task = nil
            changed()
        }
        self.task = task
        return task
    }

    private func load(_ read: Read, in selection: ChatScopeInput) async {
        let key = TranscriptKey.chat(selection.chatID)
        let around: String?
        switch read {
        case .refresh: around = anchors[selection.chatID]
        case .around(let id):
            if contains(id) {
                jump = id
                changed()
                return
            }
            around = id
        case .latest: around = nil
        }
        do {
            let page = try await readPage(MessagePageRequest(scope: selection, aroundMessageID: around))
            try Task.checkCancellation()
            guard requested?.isNavigation != true else { return }
            if let around, !page.messages.contains(where: { $0.id == around }) { throw MissingMessage() }
            store.write(page, to: key, as: .replace)
            didReadPage(selection, page.messages)
            readFailed = false
            switch read {
            case .around(let id):
                anchors[selection.chatID] = id
                jump = id
            case .latest:
                anchors[selection.chatID] = nil
                jump = page.messages.last?.id
            case .refresh:
                break
            }
        } catch {
            guard !Task.isCancelled, requested?.isNavigation != true else { return }
            switch read {
            case .around: jumpFailed = true
            case .refresh, .latest: readFailed = true
            }
            print("Couldn’t load messages", error.localizedDescription)
        }
        // Publish the jump with the page that contains it, ahead of a queued refresh.
        if requested != nil || !dirtyMessages.isEmpty { changed() }
    }

    private func loadEntity(_ id: String, in selection: ChatScopeInput) async {
        do {
            let input = ChatMessageInput(serverID: selection.serverID, chatID: selection.chatID, messageID: id)
            let entity = try await readEntity(input)
            try Task.checkCancellation()
            guard entity.message.id == id, entity.message.chatID == selection.chatID,
                  entity.message.serverID == selection.serverID else { throw MissingMessage() }
            store.setEntity(entity)
            if !dirtyMessages.isEmpty { changed() }
        } catch {
            guard !Task.isCancelled else { return }
            print("Couldn’t refresh message", error.localizedDescription)
            if requested == nil { requested = .refresh }
        }
    }

    private struct MissingMessage: Error {}
}

struct MessagePageRequest: Encodable, Sendable {
    let scope: ChatScopeInput
    let aroundMessageID: String?

    enum CodingKeys: String, CodingKey {
        case serverID = "serverId"
        case chatID = "chatId"
        case aroundMessageID = "aroundMessageId"
    }

    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(scope.serverID, forKey: .serverID)
        try container.encode(scope.chatID, forKey: .chatID)
        try container.encodeIfPresent(aroundMessageID, forKey: .aroundMessageID)
    }
}
