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

/// The model and repo chips of a new Task, after desktop Home's
/// `ModelSelector` and `HomeRepoPickers`: no repo by default, and a picked
/// repo starts on its default branch until another is picked.
extension AuthenticatedHausView {
    static let noRepoChoiceID = "no-repo"

    func askCatalogModel(_ id: String?) -> ComputerModelSummary? {
        guard let id else { return nil }
        return (store.modelConnections?.runtimeCatalog ?? []).lazy.flatMap(\.models).first { $0.id == id }
    }

    /// Desktop Home's `ModelSelector` as one chip: the model, then its effort.
    func askModelPicker(models: [AskAnythingChoice], model: String?, effort: AgentReasoningEffort?) -> AskAnythingPicker {
        let efforts = askCatalogModel(model).map(AskAnythingPlan.efforts) ?? []
        return AskAnythingPicker(
            id: "Model",
            sections: [
                AskAnythingPickerSection(
                    title: "Model",
                    choices: models,
                    selection: Binding(get: { model }, set: { ask.model = $0 }),
                    empty: "No models"
                ),
                AskAnythingPickerSection(
                    title: "Effort",
                    choices: efforts.map { AskAnythingChoice(id: $0.rawValue, name: $0.displayName) },
                    selection: Binding(
                        get: { effort?.rawValue },
                        set: { ask.effort = $0.flatMap(AgentReasoningEffort.init(rawValue:)) }
                    ),
                    empty: "Effort"
                ),
            ],
            systemImage: "sparkles"
        )
    }

    /// The repo and, once one is picked, its base branch as one chip.
    func askRepoPicker(repo: String?) -> AskAnythingPicker {
        let repoSection = AskAnythingPickerSection(
            title: "Repository",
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
            empty: "No repo"
        )
        return AskAnythingPicker(
            id: "Repository",
            sections: [repoSection] + (repo.map { [askBranchSection(repo: $0)] } ?? []),
            systemImage: "chevron.left.forwardslash.chevron.right"
        )
    }

    /// Offers nothing, so the menu leaves it out and the chip names only the
    /// repo, until the Server reads the repo's branches.
    private func askBranchSection(repo: String) -> AskAnythingPickerSection {
        let branches = ask.branches[repo]
        let defaultBranch = branches?.defaultBranch
        return AskAnythingPickerSection(
            title: "Base branch",
            choices: (branches?.names ?? []).map { AskAnythingChoice(id: $0, name: $0) },
            selection: Binding(
                get: { ask.ref ?? defaultBranch },
                set: { picked in ask.ref = picked == defaultBranch ? nil : picked }
            ),
            empty: "Default branch"
        )
    }

    func loadAskBranches(_ repo: String?) async {
        guard let repo, ask.branches[repo] == nil, let branches = await store.loadRepoBranches(repo) else { return }
        ask.branches[repo] = branches
    }
}
