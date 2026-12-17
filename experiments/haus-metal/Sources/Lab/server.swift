import Foundation
import HausModels
import HausTransport

private actor MemoryCredentials: NativeCredentialStore {
  private var credentials: NativeAuthCredentials?
  private var revision: UInt64 = 0
  func load() -> NativeAuthCredentials? { credentials }
  func advance(revision: UInt64) { self.revision = max(self.revision, revision) }
  func save(_ credentials: NativeAuthCredentials, revision: UInt64) {
    if self.revision == revision { self.credentials = credentials }
  }
  func clear(revision: UInt64) {
    if self.revision == revision { credentials = nil }
  }
}

@MainActor final class LocalServer {
  let client: TRPCClient
  let auth: NativeAuthClient
  let app: Workbench
  private var chats: [ChatSummary] = []
  private var connected = false
  private var read: Task<Void, Never>?
  private var dirty = false

  init(port: UInt16, app: Workbench) {
    let origin = URL(string: "http://127.0.0.1:\(port)")!
    let auth = NativeAuthClient(
      serverOrigin: origin, development: true, credentialStore: MemoryCredentials())
    self.auth = auth
    self.app = app
    client = TRPCClient(
      config: AppConfig(serverOrigin: origin, productVersion: "0.0.0"),
      sessionTokenProvider: ClosureSessionTokenProvider { try await auth.readAccessToken() },
      decoder: HausJSON.decoder())
  }

  func run() async throws {
    _ = try await auth.createDevelopmentSession()
    let server: ServerSummary = try await client.mutation("server.developmentBootstrap")
    let scope = ["serverId": server.id]
    chats = try await client.query("chat.list", input: scope)
    app.titles = chats.map { $0.name ?? $0.peerAgentDisplayName ?? $0.id }
    app.replace([])
    app.select = { [weak self] _ in self?.switchChat() }
    let stream: AsyncThrowingStream<MessageCreatedEvent, Error> = client.subscribe(
      RealtimeStream.messageCreated.path, input: scope,
      onConnected: { [weak self] in await self?.connection(true) },
      onDisconnected: { [weak self] in await self?.connection(false) })
    for try await event in stream {
      guard event.serverID == server.id, event.chatID == selected?.id else { continue }
      refresh()
    }
    connection(false)
  }

  private var selected: ChatSummary? {
    chats.isEmpty ? nil : chats[Int(app.workspace.selected)]
  }

  private func connection(_ up: Bool) {
    connected = up
    app.status = up ? .reading : .offline
    app.changed()
    if up { refresh() }
  }

  private func switchChat() {
    read?.cancel()
    read = nil
    dirty = false
    refresh()
  }

  private func refresh() {
    if read != nil {
      dirty = true
      return
    }
    guard let chat = selected else { return }
    read = Task {
      defer {
        if !Task.isCancelled {
          read = nil
          if dirty {
            dirty = false
            refresh()
          }
        }
      }
      do {
        let page: ChatMessagePage = try await client.query(
          "chat.messages",
          input: ["serverId": chat.serverID, "chatId": chat.id])
        try Task.checkCancellation()
        let rows = page.messages.sorted { $0.sequence > $1.sequence }.map { message in
          let name: String
          let identity: String
          switch message.author {
          case .agent(let id, let profile), .human(let profile, let id):
            identity = id
            name = profile?.displayName ?? id
          case .system:
            identity = "system"
            name = "Haus"
          }
          return Row(identity: identity, author: name, body: message.content)
        }
        app.status = connected ? .live : .offline
        app.replace(rows)
        print("Local read: \(chats.count) chats, \(rows.count) messages")
      } catch {
        guard !Task.isCancelled else { return }
        app.status = .failed
        app.changed()
        print(error)
      }
    }
  }
}
