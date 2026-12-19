import HausAppModel
import HausModels
import HausTransport

/// Unread counts for sidebar Task rows. Task chats are absent from `chat.list`, so this
/// reads `chat.unreadPreviews` the way the Electron sidebar does and keys counts by chat ID.
@MainActor final class SidebarUnread {
    private let client: TRPCClient
    private let scope: ServerScope
    private var reading: Task<Void, Never>?
    private var dirty = false
    private(set) var byChat: [String: Int] = [:]
    var landed: () -> Void = {}

    init(_ client: TRPCClient, scope: ServerScope) {
        self.client = client
        self.scope = scope
    }

    /// Coalesces bursts of events into one read in flight plus at most one follow-up.
    func refresh() {
        dirty = true
        guard reading == nil, let ticket = scope.ticket else { return }
        reading = Task {
            while dirty && !Task.isCancelled {
                dirty = false
                do {
                    let list: ChatUnreadPreviewList = try await client.query(
                        "chat.unreadPreviews", input: ServerScopeInput(serverID: ticket.serverID))
                    guard !Task.isCancelled, scope.isCurrent(ticket) else { break }
                    let counts = Dictionary(list.previews.map { ($0.chatID, $0.unreadCount) }, uniquingKeysWith: +)
                    if counts != byChat {
                        byChat = counts
                        landed()
                    }
                } catch {
                    if !Task.isCancelled { print("Task unread counts failed", error.localizedDescription) }
                }
            }
            if !Task.isCancelled { reading = nil }
        }
    }

    func reset() {
        reading?.cancel()
        reading = nil
        dirty = false
        byChat = [:]
    }
}
