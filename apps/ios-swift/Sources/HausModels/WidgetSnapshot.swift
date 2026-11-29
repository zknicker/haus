import Foundation

/// What the My Tasks widget shows: the Tasks the reader follows on one
/// Server that are still active, in the Tasks tab's order. The app writes it
/// to the App Group; the widget only reads it (specs/ios-widgets.md).
public struct WidgetSnapshot: Codable, Equatable, Sendable {
    /// The widget kind every reload names.
    public static let myTasksKind = "chat.haus.ios.MyTasks"
    /// The most rows any size shows: systemLarge.
    public static let rowLimit = 9

    public let serverID: String
    /// Every followed active Task, including those past `rows`.
    public let activeCount: Int
    public let workingCount: Int
    public let rows: [WidgetTaskRow]

    public init(serverID: String, activeCount: Int, workingCount: Int, rows: [WidgetTaskRow]) {
        self.serverID = serverID
        self.activeCount = activeCount
        self.workingCount = workingCount
        self.rows = rows
    }

    /// My tasks (the Tasks the reader follows, not archived), grouped by
    /// status in `TaskActivityStatus.listOrder` and newest first within each.
    public static func myTasks(
        _ tasks: [TaskRecord],
        serverID: String,
        lead: (TaskRecord) -> WidgetTaskLead
    ) -> WidgetSnapshot {
        let mine = tasks.filter { $0.followed && !$0.isArchived }
        let ordered = TaskActivityStatus.listOrder.flatMap { status in
            TaskRecord.pageOrdered(mine.filter { $0.status == status })
        }
        return WidgetSnapshot(
            serverID: serverID,
            activeCount: mine.count,
            workingCount: mine.count(where: { $0.status == .working }),
            rows: ordered.prefix(rowLimit).map { WidgetTaskRow($0, lead: lead($0)) }
        )
    }

    /// Nothing waits on the reader. Rows that need the reader sort first, so
    /// the top row answers for all of them.
    public var isQuiet: Bool {
        rows.first?.status != .needsYou
    }

    /// The Tasks a size showing `shown` rows leaves out.
    public func hiddenCount(showing shown: Int) -> Int {
        max(0, activeCount - min(shown, rows.count))
    }

    /// Every avatar file a row draws.
    public var avatarFiles: Set<String> {
        Set(rows.compactMap(\.lead.avatarFile))
    }
}

/// One Task row: its title, what it is doing, and whose work it is.
public struct WidgetTaskRow: Codable, Equatable, Identifiable, Sendable {
    /// The Task id.
    public let id: String
    public let shortID: String
    public let title: String
    public let activity: TaskActivity
    public let needsYou: Bool
    public let createdAt: Date
    public let updatedAt: Date
    public let lead: WidgetTaskLead

    public init(
        id: String,
        shortID: String,
        title: String,
        activity: TaskActivity,
        needsYou: Bool,
        createdAt: Date,
        updatedAt: Date,
        lead: WidgetTaskLead
    ) {
        self.id = id
        self.shortID = shortID
        self.title = title
        self.activity = activity
        self.needsYou = needsYou
        self.createdAt = createdAt
        self.updatedAt = updatedAt
        self.lead = lead
    }

    public init(_ task: TaskRecord, lead: WidgetTaskLead) {
        self.init(
            id: task.id,
            shortID: task.shortID,
            title: task.title,
            activity: task.activity,
            needsYou: task.needsYou,
            createdAt: task.createdAt,
            updatedAt: task.updatedAt,
            lead: lead
        )
    }

    public var status: TaskActivityStatus {
        TaskActivityStatus(activity: activity, needsYou: needsYou)
    }
}

/// The face a row leads with: the Task's Captain, or the person who started
/// a Task no Captain runs.
public struct WidgetTaskLead: Codable, Equatable, Sendable {
    public enum Kind: String, Codable, Sendable {
        case captain
        case person
    }

    public let kind: Kind
    public let id: String
    public let name: String
    /// The avatar's file in the store's avatar directory, when it has one.
    public let avatarFile: String?

    public init(kind: Kind, id: String, name: String, avatarFile: String?) {
        self.kind = kind
        self.id = id
        self.name = name
        self.avatarFile = avatarFile
    }

    /// The file an avatar URL is saved as. Avatar URLs name immutable bytes,
    /// so a new avatar gets a new file and an unchanged one is never rewritten.
    public static func avatarFileName(for url: URL) -> String {
        let hash = url.absoluteString.utf8.reduce(UInt64(14_695_981_039_346_656_037)) {
            ($0 ^ UInt64($1)) &* 1_099_511_628_211
        }
        return String(hash, radix: 16) + ".png"
    }
}
