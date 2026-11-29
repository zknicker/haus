import Foundation
import HausModels

/// A Task chat's header: the Task's title, its disc, and the model it runs
/// on. Its pull requests and files live in the Work view.
public struct TaskChatHeaderPresentation: Hashable, Sendable {
    public let shortID: String
    public let title: String
    public let disc: TaskDiscState
    public let model: String?

    public init(shortID: String, title: String, disc: TaskDiscState, model: String? = nil) {
        self.shortID = shortID
        self.title = title
        self.disc = disc
        self.model = model
    }

    public init(_ task: TaskRecord, model: String? = nil) {
        self.init(shortID: task.shortID, title: task.title, disc: TaskDiscState(task), model: model)
    }

    /// The line under the title: the activity, then the model.
    public var statusLine: String {
        [disc.label, model].compactMap(\.self).joined(separator: " · ")
    }
}

public struct TaskStartedFromPresentation: Hashable, Sendable {
    public let placeLabel: String
    public let excerpt: String?

    public init(placeLabel: String, excerpt: String?) {
        self.placeLabel = placeLabel
        self.excerpt = excerpt
    }

    public var title: String { "Started from \(placeLabel)" }
}
