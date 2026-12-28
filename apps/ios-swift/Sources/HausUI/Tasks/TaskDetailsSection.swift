import Foundation
import HausModels
import SwiftUI

/// A Task's Details (desktop `agent-panel/task/task-facts.tsx`), who started
/// it and its Status, over its Setup (`task-setup.tsx`): every repo it has open
/// with its branch, the Machine and the Model.
public struct TaskDetailsPresentation: Hashable, Sendable {
    public let startedBy: TaskStartedByPresentation?
    /// The activity, or Archived.
    public let status: String
    public let checkouts: [TaskCheckout]
    /// The Machine's name, with its health when it is not healthy.
    public let machine: String?
    public let model: String?

    public init(startedBy: TaskStartedByPresentation?, status: String, checkouts: [TaskCheckout] = [], machine: String?, model: String?) {
        self.startedBy = startedBy
        self.status = status
        self.checkouts = checkouts
        self.machine = machine
        self.model = model
    }

    var setup: [TaskSetupFact] {
        let repos = checkouts.flatMap { checkout in
            [
                TaskSetupFact(id: "repo:\(checkout.repo)", label: "Repo", value: checkout.repo),
                checkout.branch.map { TaskSetupFact(id: "branch:\(checkout.repo)", label: "Branch", value: $0) },
            ]
        }
        let facts = repos + [
            machine.map { TaskSetupFact(id: "machine", label: "Machine", value: $0) },
            model.map { TaskSetupFact(id: "model", label: "Model", value: $0) },
        ]
        return facts.compactMap(\.self)
    }
}

struct TaskSetupFact: Identifiable, Hashable {
    let id: String
    let label: String
    let value: String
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
                CellRow(startedBy.label) {
                    if startedBy.opens {
                        Button(action: onOpenOrigin) {
                            CellTriggerLabel(startedBy.text, indicator: .push) { person(startedBy) }
                        }
                        .buttonStyle(.cellTrigger)
                        .accessibilityLabel("\(startedBy.label) \(startedBy.text)")
                        .accessibilityHint(startedBy.origin == nil ? "" : "Opens the message the Task started from")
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
            let setup = details.setup
            if !setup.isEmpty {
                SectionCountLabel("Setup", count: nil)
                    .padding(.top, HausDensity.sectionTop)
                    .padding(.bottom, HausDensity.sectionLabelGap)
                ForEach(setup) { row in
                    if row.id != setup.first?.id { HausRule() }
                    fact(row.label, row.value)
                }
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
            checkouts: [
                TaskCheckout(branch: "haus/keep-drafts", repo: "acme/app"),
                TaskCheckout(branch: nil, repo: "acme/docs"),
            ],
            machine: "Mac mini · Offline",
            model: "Opus 4"
        ),
        onOpenOrigin: {}
    )
    .padding(.horizontal, 16)
}
