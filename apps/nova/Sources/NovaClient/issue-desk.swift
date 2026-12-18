import Foundation
import HausAppModel
import HausModels
import HausTransport

/// The Issue board's Server reads and writes. Each write carries the card's version,
/// replaces the card with the Server's answer and refreshes the Work list. A refusal
/// keeps the previous card and rereads the board.
@MainActor package final class IssueDesk {
    package private(set) var cards: [IssueCard]?
    package private(set) var tasks: [IssueTaskOption] = []
    package private(set) var people: [IssueOption] = []
    package private(set) var writing: String?
    package private(set) var error: String?
    package var changed: () -> Void = {}
    private weak var conversation: Conversation?
    private var read: Task<Void, Never>?

    init(_ conversation: Conversation) {
        self.conversation = conversation
    }

    package func card(_ id: String) -> IssueCard? { cards?.first { $0.id == id } }

    package func name(of assignee: IssueAssignee?) -> String {
        guard let assignee else { return "Unassigned" }
        if let person = people.first(where: { $0.assignee == assignee }) { return person.name }
        if case .task(let id) = assignee, let task = tasks.first(where: { $0.id == id }) { return task.title }
        return "Someone else"
    }

    package func load() {
        guard let conversation, let ticket = conversation.scope.ticket else {
            error = "Couldn’t load Issues."
            return changed()
        }
        let client = conversation.client
        read?.cancel()
        read = Task {
            do {
                let scope = ServerScopeInput(serverID: ticket.serverID)
                let issues: [IssueCard] = try await client.query("issue.list", input: scope)
                let open = try await client.call(TaskProcedures.list, TaskListInput(serverID: ticket.serverID))
                guard conversation.scope.isCurrent(ticket), !Task.isCancelled else { return }
                cards = issues
                tasks = open.map { IssueTaskOption(id: $0.id, title: $0.title, shortID: $0.shortID) }
                people = Self.people(conversation)
                error = nil
            } catch {
                guard conversation.scope.isCurrent(ticket), !Task.isCancelled else { return }
                self.error = "Couldn’t load Issues."
                print("Issue board read failed", error.localizedDescription)
            }
            changed()
        }
    }

    /// Each change answers false when it can't start, such as while another change is saving,
    /// so the board can refuse it visibly instead of losing it.
    @discardableResult package func assign(_ id: String, to assignee: IssueAssignee?) -> Bool {
        guard card(id)?.assignee != assignee else { return true }
        return write(id, .update(.assignee(assignee)), failure: "Couldn’t change the assignee.")
    }

    @discardableResult package func move(_ id: String, to status: IssueStatus) -> Bool {
        guard card(id)?.status != status else { return true }
        return write(id, .update(.status(status)), failure: "Couldn’t change the status.")
    }

    @discardableResult package func link(_ id: String, task: String) -> Bool {
        guard card(id)?.taskIDs.contains(task) == false else { return true }
        return write(id, .link(task), failure: "Couldn’t link the Task.")
    }

    private enum Write: Sendable { case update(IssueChange), link(String) }

    private func write(_ id: String, _ write: Write, failure: String) -> Bool {
        guard writing == nil, let card = card(id), let conversation, let ticket = conversation.scope.ticket else {
            return false
        }
        let client = conversation.client
        read?.cancel()
        writing = id
        error = nil
        changed()
        Task {
            do {
                let result: IssueResult
                switch write {
                case .update(let change):
                    result = try await client.mutation("issue.update", input: IssueUpdateInput(
                        expectedVersion: card.version, issueID: id, serverID: ticket.serverID, change: change))
                case .link(let task):
                    result = try await client.mutation("issue.linkTask", input: IssueLinkInput(
                        expectedVersion: card.version, issueID: id, serverID: ticket.serverID, taskID: task))
                }
                writing = nil
                guard conversation.scope.isCurrent(ticket) else { return }
                cards = cards?.map { $0.id == id ? result.issue : $0 }
                conversation.issuesChanged()
            } catch {
                writing = nil
                guard conversation.scope.isCurrent(ticket) else { return }
                self.error = failure
                print(failure, error.localizedDescription)
                load()
            }
            changed()
        }
        return true
    }

    private static func people(_ conversation: Conversation) -> [IssueOption] {
        let viewer = conversation.viewerID.map { [IssueOption(assignee: .user($0), name: "Me")] } ?? []
        return viewer + conversation.sidebar.agents.map { IssueOption(assignee: .captain($0.id), name: $0.displayName) }
    }
}

extension Conversation {
    package func issueDesk() -> IssueDesk {
        let desk = IssueDesk(self)
        openBoard = desk
        return desk
    }

    /// Keeps the visible Work list in step with an acknowledged Issue write.
    func issuesChanged() {
        if sections.current == .issues { sections.show(.issues, chats: chats) }
    }
}
