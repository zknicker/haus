import Foundation
import HausModels
import HausTransport
import Observation
import OSLog

/// The Task snapshots: details, unread Task chats, the active Tasks, and the
/// Tasks tab's list. Every snapshot stays absent until its first read, so
/// "nothing here" is never confused with "not yet known", and a task event
/// refreshes only what this client holds.
@MainActor
@Observable
public final class TasksModel {
    public internal(set) var detailsByID: [String: TaskDetail] = [:]
    /// `taskCheckout.list`, by Task id.
    public internal(set) var checkoutsByTaskID: [String: [TaskCheckout]] = [:]
    public internal(set) var unreadTasks: [ChatUnreadPreview]?
    /// `task.listActive`, the Home tab's active Tasks.
    public internal(set) var activeTasks: [TaskRecord]? {
        get { storedActiveTasks }
        set {
            guard storedActiveTasks != newValue else { return }
            storedActiveTasks = newValue
        }
    }
    private var storedActiveTasks: [TaskRecord]?
    /// The Tasks tab's `task.list`: the active Tasks or the archived ones.
    public internal(set) var list: TaskListSnapshot?
    /// `project.list`: the Projects a new Task can start in, and the names
    /// Task rows show.
    public internal(set) var projects: [Project]?

    @ObservationIgnored let client: TRPCClient
    @ObservationIgnored let scope: ServerScope
    @ObservationIgnored var detailReads = ReadSequence<String>()
    @ObservationIgnored var checkoutReads = ReadSequence<String>()
    @ObservationIgnored var unreadReads = ReadSequence<WholeList>()
    @ObservationIgnored var activeReads = ReadSequence<WholeList>()
    @ObservationIgnored var listReads = ReadSequence<WholeList>()
    @ObservationIgnored var projectReads = ReadSequence<WholeList>()
    /// The newest `task.get` for each Task still waiting on its answer.
    @ObservationIgnored private var runningDetails: [String: Task<TaskDetail, any Error>] = [:]
    /// Whether the next list refresh asks for archived Tasks: the last list shown.
    @ObservationIgnored public internal(set) var listArchived: Bool?

    public init(client: TRPCClient, scope: ServerScope) {
        self.client = client
        self.scope = scope
    }

    public func reset() {
        detailsByID = [:]
        runningDetails = [:]
        checkoutsByTaskID = [:]
        unreadTasks = nil
        activeTasks = nil
        list = nil
        projects = nil
        listArchived = nil
        detailReads.reset()
        checkoutReads.reset()
        unreadReads.reset()
        activeReads.reset()
        listReads.reset()
        projectReads.reset()
    }

    // MARK: - Details

    public func reloadDetail(taskID: String) async throws {
        _ = try await startDetailRead(taskID: taskID).value
    }

    /// Runs apart from its caller, so a screen that goes away does not take the answer from
    /// anyone else waiting on it.
    private func startDetailRead(taskID: String) throws -> Task<TaskDetail, any Error> {
        let read = try beginDetailRead(taskID: taskID)
        let running = Task {
            defer { if detailReads.isNewest(read) { runningDetails[taskID] = nil } }
            let detail = try await client.call(TaskProcedures.get, TaskGetInput(serverID: read.serverID, taskID: taskID))
            landDetail(detail, for: read)
            return detail
        }
        runningDetails[taskID] = running
        return running
    }

    public func heldPullRequest(_ pull: PullRequestKey, taskID: String) -> PullRequestReading? {
        detailsByID[taskID]?.pullRequests.first { $0.key == pull }
    }

    /// The pull request in the `task.get` running now, or in a new one; nil when the Task no
    /// longer carries it.
    public func pullRequest(_ pull: PullRequestKey, taskID: String) async throws -> PullRequestReading? {
        do {
            let detail = try await (runningDetails[taskID] ?? startDetailRead(taskID: taskID)).value
            return detail.pullRequests.first { $0.key == pull }
        } catch {
            // A newer read may have begun while this one was failing.
            guard runningDetails[taskID] != nil else { throw error }
            return try await pullRequest(pull, taskID: taskID)
        }
    }

    public func beginDetailRead(taskID: String) throws -> ScopedRead<String> {
        try detailReads.begin(taskID, in: scope)
    }

    @discardableResult
    public func landDetail(_ detail: TaskDetail, for read: ScopedRead<String>) -> Bool {
        guard scope.accepts(read, in: detailReads) else { return false }
        if detailsByID[read.key] != detail { detailsByID[read.key] = detail }
        return true
    }

    // MARK: - Checkouts

    public func reloadCheckouts(taskID: String) async throws {
        let read = try beginCheckoutsRead(taskID: taskID)
        let answer = try await client.call(TaskProcedures.checkouts, TaskGetInput(serverID: read.serverID, taskID: taskID))
        landCheckouts(answer.checkouts, for: read)
    }

    public func beginCheckoutsRead(taskID: String) throws -> ScopedRead<String> {
        try checkoutReads.begin(taskID, in: scope)
    }

    @discardableResult
    public func landCheckouts(_ checkouts: [TaskCheckout], for read: ScopedRead<String>) -> Bool {
        guard scope.accepts(read, in: checkoutReads) else { return false }
        if checkoutsByTaskID[read.key] != checkouts { checkoutsByTaskID[read.key] = checkouts }
        return true
    }

    // MARK: - Unread Task chats

    public func reloadUnreadTasks() async throws {
        let read = try beginUnreadRead()
        let loaded: ChatUnreadPreviewList = try await client.query(
            "chat.unreadPreviews",
            input: ServerScopeInput(serverID: read.serverID)
        )
        landUnreadTasks(loaded.taskPreviews, for: read)
    }

    public func beginUnreadRead() throws -> ScopedRead<WholeList> {
        try unreadReads.begin(.all, in: scope)
    }

    @discardableResult
    public func landUnreadTasks(_ tasks: [ChatUnreadPreview], for read: ScopedRead<WholeList>) -> Bool {
        guard scope.accepts(read, in: unreadReads, reconciling: .unreadTasks) else { return false }
        if unreadTasks != tasks { unreadTasks = tasks }
        return true
    }

    public func isUnreadTaskChat(_ chatID: String) -> Bool {
        unreadTasks?.contains { $0.chatID == chatID } == true
    }

    // MARK: - Lookups

    /// Every Task record this client holds, newest version first per id.
    public var heldRecords: [TaskRecord] {
        var byID: [String: TaskRecord] = [:]
        let records = detailsByID.values.map(\.task) + (activeTasks ?? []) + (list?.tasks ?? [])
        for record in records where (byID[record.id]?.version ?? 0) < record.version {
            byID[record.id] = record
        }
        return Array(byID.values)
    }

    /// The newest version this client holds, so the card, the pane and the
    /// lists all say what the latest read said.
    public func record(taskID: String) -> TaskRecord? {
        [
            detailsByID[taskID]?.task,
            activeTasks?.first { $0.id == taskID },
            list?.tasks.first { $0.id == taskID },
        ]
        .compactMap(\.self)
        .max { $0.version < $1.version }
    }

    /// What the held list row says of the Task's pull requests: `task.get` answers with a record
    /// that carries none, and that record is often the newest.
    public func pullStatuses(taskID: String) -> [TaskPullStatus]? {
        (activeTasks?.first { $0.id == taskID } ?? list?.tasks.first { $0.id == taskID })?.pullStatuses
    }

    public func chatID(taskID: String) -> String? {
        record(taskID: taskID)?.chatID
            ?? unreadTasks?.first { $0.task?.taskID == taskID }?.chatID
    }

    public func taskID(chatID: String) -> String? {
        heldRecords.first { $0.chatID == chatID }?.id
            ?? unreadTasks?.first { $0.chatID == chatID }?.task?.taskID
    }

    static let logger = Logger(subsystem: "chat.haus.ios", category: "tasks")
}
