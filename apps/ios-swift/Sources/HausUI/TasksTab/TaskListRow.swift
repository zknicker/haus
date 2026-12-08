import HausModels
import SwiftUI

/// Who started a Task, as its list row leads with them.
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
/// starter's avatar, the Task's code, and its title, over the Project,
/// model, Machine, and age. The dense list column keeps the same layout at
/// its own scale.
struct TaskListRow: View {
    let task: TaskRecord
    let disc: TaskDiscState
    let content: TaskListContent
    let now: Date

    @Environment(\.isDenseList) private var isDense
    @ScaledMetric(relativeTo: .subheadline) private var denseMark = HausDensity.listAvatar
    @ScaledMetric(relativeTo: .body) private var regularMark = ListLead.markSide

    var body: some View {
        Group {
            if isDense { denseRow } else { regularRow }
        }
        .accessibilityElement(children: .combine)
        .accessibilityValue(accessibilityValue)
    }

    private var isUnread: Bool {
        content.unreadTaskIDs.contains(task.id)
    }

    private var starter: TaskStarter? {
        content.starters[task.createdBy]
    }

    private var denseRow: some View {
        DenseListRow(title: task.title, key: task.shortID, isUnread: isUnread) {
            starterMark(side: denseMark)
        } subtitle: {
            WorkMetaLine(pieces: content.metaPieces(task, now: now))
        } trailing: {
            DenseListTrailing(isUnread: isUnread)
        }
    }

    private var regularRow: some View {
        HStack(alignment: .top, spacing: 0) {
            starterMark(side: regularMark).listLeadSlot()
            VStack(alignment: .leading, spacing: 3) {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(task.shortID)
                        .hausFont(.metadata)
                        .monospaced()
                        .foregroundStyle(HausPlatformColor.mutedInk)
                    Text(task.title)
                        .hausFont(.reading)
                        .foregroundStyle(HausPlatformColor.ink)
                        .lineLimit(1)
                }
                WorkMetaLine(pieces: content.metaPieces(task, now: now))
                    .hausFont(.chrome)
                    .foregroundStyle(HausPlatformColor.mutedInk)
                    .lineLimit(1)
            }
            Spacer(minLength: 12)
            ListUnreadDot()
                .opacity(isUnread ? 1 : 0)
                .padding(.top, 7)
        }
        .padding(.vertical, 8)
        .frame(minHeight: 60, alignment: .top)
        .contentShape(.rect)
    }

    @ViewBuilder
    private func starterMark(side: CGFloat) -> some View {
        switch starter {
        case .person(let name, let avatarURL):
            AvatarView(name: name, url: avatarURL, size: side)
        case .captain(let captain):
            CaptainFaceMark(captain: captain, side: side)
        case nil:
            TaskActivityDisc(state: disc, size: side * 0.8, surface: HausPlatformColor.canvas)
        }
    }

    private var accessibilityValue: String {
        [
            disc.label,
            starter.map { "Started by \($0.name)" },
            isUnread ? "Unread" : nil,
        ]
        .compactMap(\.self)
        .joined(separator: ", ")
    }
}
