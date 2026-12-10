import HausAppModel
import HausModels
import HausUI
import SwiftUI

/// The picks a new Task starts with, resolved against what the pickers offer.
struct AskedTaskStart {
    let projectID: String?
    let computerID: String?
    let model: String?
    let effort: AgentReasoningEffort?
    let repo: TaskStartInput.Repo?
}

/// The effort, repo and branch pickers of a new Task, desktop Home's model
/// effort and `HomeRepoPickers`: no repo by default, and a picked repo starts
/// on its default branch until another is picked.
extension AuthenticatedHausView {
    static let noRepoChoiceID = "no-repo"

    func askCatalogModel(_ id: String?) -> ComputerModelSummary? {
        guard let id else { return nil }
        return (store.modelConnections?.runtimeCatalog ?? []).lazy.flatMap(\.models).first { $0.id == id }
    }

    func askEffortPicker(model: String?, effort: AgentReasoningEffort?) -> AskAnythingPicker {
        let efforts = askCatalogModel(model).map(AskAnythingPlan.efforts) ?? []
        return AskAnythingPicker(
            id: "Effort",
            choices: efforts.map { AskAnythingChoice(id: $0.rawValue, name: $0.displayName) },
            selection: Binding(
                get: { effort?.rawValue },
                set: { ask.effort = $0.flatMap(AgentReasoningEffort.init(rawValue:)) }
            ),
            empty: "Effort",
            systemImage: "gauge.with.needle"
        )
    }

    func askRepoPicker(repo: String?) -> AskAnythingPicker {
        AskAnythingPicker(
            id: "Repository",
            choices: [AskAnythingChoice(id: Self.noRepoChoiceID, name: "No repo")]
                + ask.repos.map { AskAnythingChoice(id: $0, name: $0) },
            selection: Binding(
                get: { repo ?? Self.noRepoChoiceID },
                set: { picked in
                    let next = picked == Self.noRepoChoiceID ? nil : picked
                    guard next != ask.repo else { return }
                    ask.repo = next
                    ask.ref = nil
                }
            ),
            empty: "No repo",
            systemImage: "chevron.left.forwardslash.chevron.right"
        )
    }

    /// Disabled, reading "Default branch", until the Server reads the repo's branches.
    func askBranchPicker(repo: String) -> AskAnythingPicker {
        let branches = ask.branches[repo]
        let defaultBranch = branches?.defaultBranch
        return AskAnythingPicker(
            id: "Base branch",
            choices: (branches?.names ?? []).map { AskAnythingChoice(id: $0, name: $0) },
            selection: Binding(
                get: { ask.ref ?? defaultBranch },
                set: { picked in ask.ref = picked == defaultBranch ? nil : picked }
            ),
            empty: "Default branch",
            systemImage: "arrow.triangle.branch"
        )
    }

    func loadAskBranches(_ repo: String?) async {
        guard let repo, ask.branches[repo] == nil, let branches = await store.loadRepoBranches(repo) else { return }
        ask.branches[repo] = branches
    }
}
