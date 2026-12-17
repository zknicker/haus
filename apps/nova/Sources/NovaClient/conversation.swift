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
    package private(set) var channels: [ChatSummary] = []
    package private(set) var selected: ChatSummary?
    package private(set) var connection = Connection.starting
    package private(set) var readFailed = false
    package var changed: () -> Void = {}
    package var draft: Draft { selected.flatMap { drafts[$0.id] } ?? Draft() }
    package var isReading: Bool { read != nil }
    package var messages: [ChatMessage]? {
        selected.flatMap { transcripts.page(.chat($0.id))?.messages }
    }

    private let client: TRPCClient
    private let auth: NativeAuthClient
    private var transcripts = TranscriptStore()
    private var drafts: [String: Draft] = [:]
    private var read: Task<Void, Never>?

    package init(port: UInt16) {
        let origin = URL(string: "http://127.0.0.1:\(port)")!
        let auth = NativeAuthClient(
            serverOrigin: origin, development: true, credentialStore: InMemoryNativeCredentialStore())
        self.auth = auth
        client = TRPCClient(
            config: AppConfig(serverOrigin: origin, productVersion: "0.0.0"),
            sessionTokenProvider: ClosureSessionTokenProvider { try await auth.readAccessToken() },
            decoder: HausJSON.decoder())
    }

    package func start() async {
        connection = .starting
        changed()
        do {
            let session = try await auth.createDevelopmentSession()
            let server: ServerSummary = try await client.mutation("server.developmentBootstrap")
            let scope = ServerScopeInput(serverID: server.id)
            let chats: [ChatSummary] = try await client.query("chat.list", input: scope)
            let available = chats.filter { $0.kind == .channel && $0.archivedAt == nil }
            guard let all = available.first(where: \.isAll) else { throw MissingAll() }
            if self.server?.id != server.id || viewerID != session.user.id {
                transcripts = TranscriptStore()
                drafts = [:]
                selected = nil
            }
            viewerID = session.user.id
            self.server = server
            channels = [all] + available.filter { !$0.isAll }
            open(channels.first { $0.id == selected?.id } ?? all)
            let events: AsyncThrowingStream<MessageCreatedEvent, Error> = client.subscribe(
                RealtimeStream.messageCreated.path, input: scope,
                onConnected: { [weak self] in await self?.reconnect() },
                onDisconnected: { [weak self] in await self?.disconnected() })
            for try await event in events where event.serverID == server.id && event.chatID == selected?.id {
                refresh()
            }
        } catch {
            print("Local Haus connection failed", error.localizedDescription)
        }
        connection = .stopped
        changed()
    }

    package func open(_ chat: ChatSummary) {
        selected = chat
        readFailed = false
        refresh()
        changed()
    }

    package func refresh() {
        guard let chat = selected else { return }
        read?.cancel()
        read = Task {
            do {
                let page: ChatMessagePage = try await client.query(
                    "chat.messages", input: ChatScopeInput(chatID: chat.id, serverID: chat.serverID))
                try Task.checkCancellation()
                transcripts.write(page, to: .chat(chat.id), as: .replace)
                readFailed = false
            } catch {
                guard !Task.isCancelled else { return }
                readFailed = true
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
                if selected?.id == chat.id { refresh() }
            } catch {
                guard server?.id == chat.serverID, viewerID == sender else { return }
                drafts[chat.id]?.sending = false
                drafts[chat.id]?.retryNonce = nonce
                print("Send failed", error.localizedDescription)
            }
            changed()
        }
    }

    private func reconnect() {
        connection = .live
        refresh()
        changed()
    }

    private func disconnected() {
        connection = .reconnecting
        changed()
    }

    private struct MissingAll: Error {}
}
