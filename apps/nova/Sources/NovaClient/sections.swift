import Foundation
import HausAppModel
import HausModels
import HausTransport

package enum Section: Int32, CaseIterable, Sendable, Codable {
    case inbox, issues, tasks, drive, activity

    package var title: String {
        switch self {
        case .inbox: "Inbox"
        case .issues: "Work"
        case .tasks: "Find tasks"
        case .drive: "Drive"
        case .activity: "Activity"
        }
    }

    package var railItem: Section { self == .tasks ? .issues : self }
}

package struct SectionRow: Sendable {
    package let title: String
    package let detail: String
}

@MainActor package final class Sections {
    private let client: TRPCClient
    private let scope: ServerScope
    private var read: Task<Void, Never>?
    package private(set) var rows: [SectionRow]?
    package private(set) var failed = false
    package private(set) var current: Section?
    var changed: () -> Void = {}

    init(_ client: TRPCClient, scope: ServerScope) {
        self.client = client
        self.scope = scope
    }

    func show(_ section: Section?, chats: [ChatSummary]) {
        read?.cancel()
        if section != current { rows = nil }
        current = section
        failed = false
        guard let section, let ticket = scope.ticket else { return }
        read = Task {
            do {
                let page = try await load(section, serverID: ticket.serverID, chats: chats)
                guard scope.isCurrent(ticket), !Task.isCancelled else { return }
                rows = page
            } catch {
                guard scope.isCurrent(ticket), !Task.isCancelled else { return }
                failed = true
                print("Couldn’t read \(section.title)", error.localizedDescription)
            }
            changed()
        }
    }

    private func load(_ section: Section, serverID: String, chats: [ChatSummary]) async throws -> [SectionRow]
    {
        let input = ServerScopeInput(serverID: serverID)
        switch section {
        case .inbox:
            let decisions = try await client.call(DecisionProcedures.listOpen, input)
            return decisions.map { item in
                let chat = chats.first { $0.id == item.decision.chatID }
                return SectionRow(
                    title: item.decision.question, detail: chat?.sidebarTitle ?? item.decision.chatID)
            }
        case .issues:
            let issues: [Issue] = try await client.query("issue.list", input: input)
            return issues.map {
                SectionRow(
                    title: $0.title,
                    detail: $0.code + "  ·  "
                        + $0.state.id.replacingOccurrences(of: "_", with: " ").capitalized)
            }
        case .tasks:
            let tasks = try await client.call(
                TaskProcedures.list, TaskListInput(serverID: serverID, archived: false))
            return tasks.map {
                SectionRow(title: $0.title, detail: $0.shortID)
            }
        case .drive:
            let page = try await client.call(DriveProcedures.list, ArtifactListInput(serverID: serverID)!)
            return [("haus", "Haus"), ("projects", "Projects"), ("agents", "Captains")].map { path, name in
                let count = page.folders.first { $0.path == path }?.fileCount ?? 0
                let label = count == 0 ? "Empty" : count == 1 ? "1 file" : "\(count) files"
                return SectionRow(title: name, detail: label)
            }
        case .activity:
            let page = try await client.call(
                ServerTurnsProcedures.serverTurns, ServerTurnsInput(before: nil, serverID: serverID))
            return page.turns.map { turn in
                let author = chats.first { $0.captainID == turn.agentID }?.peerAgentDisplayName
                let time = turn.startedAt.formatted(date: .abbreviated, time: .shortened)
                return SectionRow(
                    title: author ?? turn.agentID, detail: turn.status.rawValue.capitalized + "  ·  " + time)
            }
        }
    }

    private struct Issue: Decodable, Sendable {
        struct State: Decodable { let id: String }
        let title, code: String
        let state: State
    }
}
