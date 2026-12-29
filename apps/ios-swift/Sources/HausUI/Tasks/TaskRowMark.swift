import HausModels
import SwiftUI

/// What leads a Task on Home and in the sidebar, by the desktop sidebar's rule (`taskMark`): its
/// disc, or once nothing is running, the pull request it left for a person.
public enum TaskRowMark: Hashable, Sendable {
    case disc(TaskDiscState)
    case pull(TaskPullStatus)

    public init(_ task: TaskRecord) {
        let disc = TaskDiscState(task)
        if disc == .active(.idle), let pull = task.leadingPull {
            self = .pull(pull)
        } else {
            self = .disc(disc)
        }
    }

    /// What VoiceOver says of the mark.
    public var label: String {
        switch self {
        case .disc(let state): state.label
        case .pull(let pull): pull.line
        }
    }
}

struct TaskRowMarkView: View {
    let mark: TaskRowMark
    let size: CGFloat

    var body: some View {
        switch mark {
        case .disc(let state):
            TaskActivityDisc(state: state, size: size, surface: HausPlatformColor.canvas)
        case .pull(let pull):
            // Sized by eye against the disc: the alert is a ring too and matches its edge, while
            // the pull request's open strokes need a little more room to weigh the same.
            let isRing = pull.mark == .attention
            HausIcon(pull.mark.icon, size: size * (isRing ? 0.9 : 1.15), weight: isRing ? 2.4 : 1.8)
                .foregroundStyle(pull.mark.color)
                .frame(width: size, height: size)
        }
    }
}

extension PullRequestMark {
    var icon: HausIconName { self == .attention ? .alert : .pullRequest }

    var color: Color {
        switch self {
        case .attention: HausPlatformColor.critical
        case .open: HausPlatformColor.positive
        case .draft: HausPlatformColor.mutedInk
        }
    }
}

#Preview("Task row marks") {
    HStack(spacing: 16) {
        TaskRowMarkView(mark: .disc(.active(.idle)), size: 24)
        TaskRowMarkView(mark: .pull(TaskPullStatus(number: 1, repository: "haus/haus", state: "open")), size: 24)
        TaskRowMarkView(mark: .pull(TaskPullStatus(number: 2, repository: "haus/haus", state: "draft")), size: 24)
        TaskRowMarkView(
            mark: .pull(TaskPullStatus(number: 3, repository: "haus/haus", state: "open", checks: "failing")),
            size: 24
        )
    }
    .padding(40)
}
