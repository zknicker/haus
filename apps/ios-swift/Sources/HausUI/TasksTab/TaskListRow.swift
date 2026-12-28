import HausModels
import SwiftUI

/// Who created a Task, as its list row names them.
public enum TaskStarter: Hashable, Sendable {
    case person(name: String, avatarURL: URL?)
    case captain(CaptainIdentity)

    var name: String {
        switch self {
        case .person(let name, _): name
        case .captain(let captain): captain.name
        }
    }
}

/// A Tasks tab row after the desktop's (`tasks/task-list-rows.tsx`): the
/// Task's status mark, then its title over who created it and how it is going,
/// with its age and Project at the end. The dense list column keeps the same
/// layout at its own scale.
struct TaskListRow: View {
    let task: TaskRecord
    let content: TaskListContent
    let now: Date

    @Environment(\.isDenseList) private var isDense
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @ScaledMetric(relativeTo: .subheadline) private var denseMark: CGFloat = 16
    @ScaledMetric(relativeTo: .body) private var regularMark: CGFloat = 18
    @ScaledMetric(relativeTo: .footnote) private var photo: CGFloat = 16

    var body: some View {
        Group {
            if isDense { denseRow } else { regularRow }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(task.title)
        .accessibilityValue(accessibilityValue)
    }

    private var isUnread: Bool {
        content.unreadTaskIDs.contains(task.id)
    }

    private var starter: TaskStarter? {
        content.starters[task.createdBy]
    }

    private var project: TaskListProject? {
        content.projects[task.projectID]
    }

    private var age: String {
        HausCompactRelativeTime.label(for: task.createdAt, now: now)
    }

    private var failedBeforeArchive: Bool {
        task.isArchived && task.activity == .failed
    }

    private var denseRow: some View {
        DenseListRow(title: task.title, isUnread: isUnread) {
            mark(size: denseMark)
        } subtitle: {
            createdLine
        } trailing: {
            HStack(spacing: 6) {
                failedChip
                DenseListTrailing(time: age, isUnread: isUnread)
            }
        }
    }

    private var regularRow: some View {
        HStack(alignment: .top, spacing: 0) {
            mark(size: regularMark).listLeadSlot()
            VStack(alignment: .leading, spacing: 3) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(task.title)
                        .hausFont(.reading)
                        .foregroundStyle(HausPlatformColor.ink)
                        .lineLimit(dynamicTypeSize.isAccessibilitySize ? 3 : 1)
                    Spacer(minLength: 0)
                    failedChip
                    Text(age)
                        .hausFont(.chrome)
                        .foregroundStyle(HausPlatformColor.mutedInk)
                        .monospacedDigit()
                        .fixedSize()
                    ListUnreadDot()
                        .opacity(isUnread ? 1 : 0)
                }
                createdLine
                    .hausFont(.chrome)
                    .foregroundStyle(HausPlatformColor.mutedInk)
            }
        }
        .padding(.vertical, 8)
        .frame(minHeight: 60, alignment: .top)
        .contentShape(.rect)
    }

    private func mark(size: CGFloat) -> some View {
        TaskActivityDisc(state: .active(task.status), size: size, surface: HausPlatformColor.canvas)
            .opacity(task.isArchived ? 0.5 : 1)
    }

    /// The Project's name gives way before the line it shares. At accessibility
    /// sizes the starter's name takes a line of its own before it is cut.
    private var createdLine: some View {
        ViewThatFits(in: .horizontal) {
            createdLine(namesProject: true)
            createdLine(namesProject: false)
            if dynamicTypeSize.isAccessibilitySize, starter != nil {
                VStack(alignment: .leading, spacing: 3) {
                    createdLine(namesProject: false, namesStarter: false)
                    Text(starterAndProgress)
                }
            }
        }
    }

    private var starterAndProgress: String {
        [starter?.name, task.progressDetail].compactMap(\.self).joined(separator: " · ")
    }

    private func createdLine(namesProject: Bool, namesStarter: Bool = true) -> some View {
        HStack(spacing: 4) {
            if let starter {
                Text("Created by").fixedSize()
                starterPhoto(starter)
                if namesStarter { Text(starterAndProgress) }
            } else if let detail = task.progressDetail {
                Text(detail)
            }
            Spacer(minLength: 8)
            if let project {
                ProjectIconBox(appearance: project.appearance, size: photo)
                if namesProject { Text(project.name) }
            }
        }
        .lineLimit(1)
    }

    @ViewBuilder
    private var failedChip: some View {
        if failedBeforeArchive {
            Text(TaskActivityStatus.failed.label)
                .hausFont(.metadata)
                .foregroundStyle(HausPlatformColor.critical)
                .fixedSize()
        }
    }

    @ViewBuilder
    private func starterPhoto(_ starter: TaskStarter) -> some View {
        switch starter {
        case .person(let name, let avatarURL):
            AvatarView(name: name, url: avatarURL, size: photo)
        case .captain(let captain):
            CaptainFaceMark(captain: captain, side: photo)
        }
    }

    private var accessibilityValue: String {
        [
            task.isArchived ? "Archived, last activity: \(task.status.label)" : task.status.label,
            starter.map { "Created by \($0.name)" },
            task.progressDetail,
            project?.name,
            age,
            isUnread ? "Unread" : nil,
        ]
        .compactMap(\.self)
        .joined(separator: ", ")
    }
}
