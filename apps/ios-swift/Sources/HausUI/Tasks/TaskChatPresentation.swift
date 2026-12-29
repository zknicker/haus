import Foundation
import HausModels

/// A Task chat's header: the Task's title, its disc, and the model it runs
/// on, or the pull request it left once nothing is running.
public struct TaskChatHeaderPresentation: Hashable, Sendable {
    public let shortID: String
    public let title: String
    public let disc: TaskDiscState
    public let model: String?
    public let pull: TaskHeaderPull?

    public init(shortID: String, title: String, disc: TaskDiscState, model: String? = nil, pull: TaskHeaderPull? = nil) {
        self.shortID = shortID
        self.title = title
        self.disc = disc
        self.model = model
        self.pull = pull
    }

    public init(_ task: TaskRecord, model: String? = nil, pull: TaskHeaderPull? = nil) {
        self.init(shortID: task.shortID, title: task.title, disc: TaskDiscState(task), model: model, pull: pull)
    }

    public enum Line: Hashable, Sendable {
        case text(String)
        case pull(TaskHeaderPull)
    }

    /// The line under the title: the connection while it is down, then a quiet Task's pull
    /// request, then the activity and the model.
    public func line(outage: String?) -> Line {
        if let outage { return .text(outage) }
        if disc == .active(.idle), let pull { return .pull(pull) }
        return .text([disc.label, model].compactMap(\.self).joined(separator: " · "))
    }
}

/// A Task's "Started by" detail (desktop `task-started-by.tsx`): the origin
/// message's author and where it was written, or with no origin the Task's
/// creator alone. A Task another Task's agent started names that Task instead.
/// Shared by the Task pane's and Task chat's Details.
public struct TaskStartedByPresentation: Hashable, Sendable {
    public let person: String
    public let avatarURL: URL?
    /// `#product`, `DM`, or a Captain's chat; nil without an origin.
    public let place: String?
    /// The message the Task started from, which the row opens.
    public let origin: TaskOrigin?
    /// Whether the row opens where the Task started: its origin message, or
    /// the Task that started it.
    public let opens: Bool

    public init(person: String, avatarURL: URL?, place: String?, origin: TaskOrigin?, opens: Bool? = nil) {
        self.person = person
        self.avatarURL = avatarURL
        self.place = place
        self.origin = origin
        self.opens = opens ?? (origin != nil)
    }

    public var label: String { place == nil ? "Started by" : "From" }

    /// `Zach · #product`, or the person alone.
    public var text: String {
        [person, place].compactMap(\.self).joined(separator: " · ")
    }
}
