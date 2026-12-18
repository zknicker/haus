import HausModels

@MainActor final class ChatTranscript {
    private enum Read {
        case refresh
        case latest
        case around(String)
        case more(HistoryDirection)

        var isNavigation: Bool {
            switch self {
            case .refresh, .more: false
            case .latest, .around: true
            }
        }
    }

    enum HistoryDirection { case older, newer }

    private let readPage: (MessagePageRequest) async throws -> ChatMessagePage
    private let readEntity: (ChatMessageInput) async throws -> ChatMessageEntity
    private var selection: ChatScopeInput?
    private var task: Task<Void, Never>?
    private var requested: Read?
    private var more: HistoryDirection?
    private var readingMore: HistoryDirection?
    private var dirtyMessages: Set<String> = []
    private var jump: String?
    private var store = TranscriptStore()
    private var anchors: [String: String] = [:]

    var followingLatest = true
    var changed: () -> Void = {}
    var didReadPage: (ChatScopeInput, [ChatMessage], Int) -> Void = { _, _, _ in }
    private(set) var readFailed = false
    private(set) var jumpFailed = false
    var isReading: Bool { task != nil }
    private var list: TranscriptList? { selection.flatMap { store.lists[.chat($0.chatID)] } }
    var isBrowsingHistory: Bool {
        selection.flatMap { anchors[$0.chatID] } != nil || list?.reachesNewest == false
    }
    var messages: [ChatMessage]? { selection.flatMap { store.page(.chat($0.chatID))?.messages } }
    var taskPreviews: [TaskPreview] { selection.flatMap { store.page(.chat($0.chatID))?.tasks } ?? [] }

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
        more = nil
        readingMore = nil
        dirtyMessages = []
        jump = nil
        jumpFailed = false
        readFailed = false
        followingLatest = true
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

    @discardableResult
    func loadMore(_ direction: HistoryDirection) -> Task<Void, Never>? {
        guard readingMore != direction, cursor(direction) != nil, requested?.isNavigation != true else { return nil }
        more = direction
        return drain()
    }

    private func cursor(_ direction: HistoryDirection) -> Int? {
        switch direction {
        case .older: list?.nextBeforeSequence
        case .newer: list?.nextAfterSequence
        }
    }

    func takeJump() -> String? {
        defer { jump = nil }
        return jump
    }

    @discardableResult
    private func enqueue(_ request: Read) -> Task<Void, Never>? {
        if request.isNavigation { more = nil }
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
                } else if let direction = more {
                    more = nil
                    readingMore = direction
                    await load(.more(direction), in: selection)
                    if !Task.isCancelled { readingMore = nil }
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
        let request: MessagePageRequest
        switch read {
        case .refresh:
            if let anchor = anchors[selection.chatID] {
                request = .init(scope: selection, aroundMessageID: anchor)
            } else {
                request = .init(scope: selection, selector: .latest)
            }
        case .around(let id):
            if contains(id) {
                jump = id
                changed()
                return
            }
            request = .init(scope: selection, aroundMessageID: id)
        case .latest:
            request = .init(scope: selection, selector: .latest)
        case .more(let direction):
            guard let cursor = cursor(direction) else { return }
            request = .init(scope: selection, selector: direction == .older ? .before(cursor) : .after(cursor))
        }
        do {
            let page = try await readPage(request)
            try Task.checkCancellation()
            guard requested?.isNavigation != true else { return }
            if let around = request.aroundMessageID, !page.messages.contains(where: { $0.id == around }) { throw MissingMessage() }
            let destination: TranscriptWrite
            switch read {
            case .refresh where request.aroundMessageID != nil: destination = .reseed
            case .refresh where page.nextBeforeSequence != nil:
                // The reader may have scrolled away while the page was in flight.
                destination = .refresh(followingLatest: followingLatest && list?.reachesNewest != false)
            case .refresh, .latest, .around: destination = .replace
            case .more(.older): destination = .older
            case .more(.newer): destination = .newer
            }
            store.write(page, to: key, as: destination)
            // A refresh can report a new send without appending it to a parked window.
            let last = list?.messageIDs.last.flatMap { store.entities[$0]?.message.sequence }
            didReadPage(selection, page.messages, last ?? 0)
            readFailed = false
            switch read {
            case .around(let id):
                anchors[selection.chatID] = id
                jump = id
            case .latest:
                anchors[selection.chatID] = nil
                jump = page.messages.last?.id
            case .more(.newer) where store.lists[key]?.reachesNewest == true:
                anchors[selection.chatID] = nil
            case .refresh, .more:
                break
            }
        } catch {
            guard !Task.isCancelled, requested?.isNavigation != true else { return }
            switch read {
            case .around: jumpFailed = true
            case .refresh, .latest, .more: readFailed = true
            }
            print("Couldn’t load messages", error.localizedDescription)
        }
        // Publish the jump with the page that contains it, ahead of a queued refresh.
        if requested != nil || more != nil || !dirtyMessages.isEmpty { changed() }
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
    enum Selector: Sendable {
        case latest, around(String), before(Int), after(Int)
    }

    let scope: ChatScopeInput
    let selector: Selector
    var aroundMessageID: String? {
        if case .around(let id) = selector { return id }
        return nil
    }

    init(scope: ChatScopeInput, selector: Selector) {
        self.scope = scope
        self.selector = selector
    }

    init(scope: ChatScopeInput, aroundMessageID: String) {
        self.init(scope: scope, selector: .around(aroundMessageID))
    }

    enum CodingKeys: String, CodingKey {
        case serverID = "serverId"
        case chatID = "chatId"
        case aroundMessageID = "aroundMessageId"
        case beforeSequence, afterSequence
    }

    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(scope.serverID, forKey: .serverID)
        try container.encode(scope.chatID, forKey: .chatID)
        switch selector {
        case .latest: break
        case .around(let id): try container.encode(id, forKey: .aroundMessageID)
        case .before(let cursor): try container.encode(cursor, forKey: .beforeSequence)
        case .after(let cursor): try container.encode(cursor, forKey: .afterSequence)
        }
    }
}
