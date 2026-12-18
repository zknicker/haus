import Foundation
import HausAppModel
import HausModels
import HausTransport

/// The filters `chat.search` accepts, matching the Electron Search page.
package struct ChatSearchFilter: Equatable, Sendable {
    package enum Window: String, CaseIterable, Sendable {
        case any, day, week, month

        package var title: String {
            switch self {
            case .any: "Any"
            case .day: "Past day"
            case .week: "Past week"
            case .month: "Past month"
            }
        }

        var seconds: TimeInterval? {
            switch self {
            case .any: nil
            case .day: 86_400
            case .week: 7 * 86_400
            case .month: 30 * 86_400
            }
        }
    }

    package var agentID: String?
    package var chatID: String?
    package var window = Window.any

    package init(agentID: String? = nil, chatID: String? = nil, window: Window = .any) {
        self.agentID = agentID
        self.chatID = chatID
        self.window = window
    }

    package var isFiltered: Bool { agentID != nil || chatID != nil || window != .any }
}

/// One search: its query, filters and Server. A response for any other search is stale.
package struct ChatSearchRequest: Equatable, Sendable {
    package let query: String
    package let filter: ChatSearchFilter
    package let serverID: String
}

extension Conversation {
    /// The request the current Server would answer, or nil when the query is empty or no Server is active.
    package func searchRequest(_ query: String, filter: ChatSearchFilter) -> ChatSearchRequest? {
        let query = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !query.isEmpty, query.count <= 500, let ticket = scope.ticket else { return nil }
        return ChatSearchRequest(query: query, filter: filter, serverID: ticket.serverID)
    }

    /// Reads one page of matches. Returns nil when the Server changed while the read was in flight.
    package func searchMessages(_ request: ChatSearchRequest) async throws -> [ChatSearchResult]? {
        guard let ticket = scope.ticket, ticket.serverID == request.serverID else { return nil }
        let filter = request.filter
        let input = ChatSearchInput(
            query: request.query, serverID: request.serverID,
            after: filter.window.seconds.map { Date(timeIntervalSinceNow: -$0) },
            authorAgentID: filter.agentID, chatID: filter.chatID)
        let results: [ChatSearchResult] = try await client.query("chat.search", input: input)
        try Task.checkCancellation()
        return scope.isCurrent(ticket) ? results : nil
    }

    /// The open page that holds a match, or nil when this window can't open its chat.
    package func searchDestination(_ result: ChatSearchResult) -> Destination? {
        let chatID = result.message.chatID
        if chats.contains(where: { $0.id == chatID }) { return .chat(chatID) }
        return sidebar.tasks.first { $0.chatID == chatID }.map { .task($0.id) }
    }
}
