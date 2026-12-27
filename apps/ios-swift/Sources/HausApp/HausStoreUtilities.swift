import Foundation
import HausModels

/// Server-backed reads and mutations used by utility navigation surfaces.
///
/// These calls deliberately stay on the existing store and tRPC client: utility
/// screens do not get a second cache or a mobile-only API abstraction.
extension HausStore {
    func searchChatMessages(input: ChatSearchInput) async throws -> [ChatSearchResult] {
        try await client.query("chat.search", input: input)
    }

    func listArchivedChats(serverID: String) async throws -> [ChatSummary] {
        try await client.query(
            "chat.listArchived",
            input: ArchivedChatsInput(serverID: serverID)
        )
    }
}
