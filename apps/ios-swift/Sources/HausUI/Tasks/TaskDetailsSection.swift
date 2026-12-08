import Foundation
import HausModels
import SwiftUI

/// A Task's Details (desktop `agent-panel/task/task-facts.tsx`): Started by,
/// Status, Machine and Model as plain values in one column. Started by opens
/// the origin message when there is one.
public struct TaskDetailsPresentation: Hashable, Sendable {
    public let startedBy: TaskStartedByPresentation?
    /// The activity, or Archived.
    public let status: String
    /// The Machine's name, with its health when it is not healthy.
    public let machine: String?
    public let model: String?

    public init(startedBy: TaskStartedByPresentation?, status: String, machine: String?, model: String?) {
        self.startedBy = startedBy
        self.status = status
        self.machine = machine
        self.model = model
    }
}

/// The Details cells, for the Task pane's column and for a Task chat's
/// details. Outside a `List` it draws its own hairlines.
public struct TaskDetailsSection: View {
    private let details: TaskDetailsPresentation
    private let onOpenOrigin: () -> Void

    public init(details: TaskDetailsPresentation, onOpenOrigin: @escaping () -> Void) {
        self.details = details
        self.onOpenOrigin = onOpenOrigin
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let startedBy = details.startedBy {
                CellRow("Started by") {
                    if startedBy.origin != nil {
                        Button(action: onOpenOrigin) {
                            CellTriggerLabel(startedBy.text, indicator: .push) { person(startedBy) }
                        }
                        .buttonStyle(.cellTrigger)
                        .accessibilityLabel("Started by \(startedBy.text)")
                        .accessibilityHint("Opens the message the Task started from")
                    } else {
                        HStack(spacing: 6) {
                            person(startedBy)
                            CellFactText(text: startedBy.text)
                        }
                    }
                }
                .frame(minHeight: HausDensity.hitTarget)
                HausRule()
            }
            fact("Status", details.status)
            if let machine = details.machine {
                HausRule()
                fact("Machine", machine)
            }
            if let model = details.model {
                HausRule()
                fact("Model", model)
            }
        }
    }

    private func fact(_ label: String, _ value: String) -> some View {
        CellRow(label, fact: value)
            .frame(minHeight: HausDensity.hitTarget)
    }

    private func person(_ startedBy: TaskStartedByPresentation) -> some View {
        AvatarView(name: startedBy.person, url: startedBy.avatarURL, size: Self.avatar)
    }

    private static let avatar: CGFloat = 16
}

#Preview("Task details") {
    TaskDetailsSection(
        details: TaskDetailsPresentation(
            startedBy: TaskStartedByPresentation(
                person: "Zach",
                avatarURL: nil,
                place: "#product",
                origin: TaskOrigin(chatID: "chat", messageID: "message")
            ),
            status: "Working",
            machine: "Mac mini · Offline",
            model: "Opus 4"
        ),
        onOpenOrigin: {}
    )
    .padding(.horizontal, 16)
}
