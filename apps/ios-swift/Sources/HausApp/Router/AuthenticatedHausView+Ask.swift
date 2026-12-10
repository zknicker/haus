import Foundation
import HausAppModel
import HausModels
import HausUI
import SwiftUI

/// A new Task's draft and picks, shared by the Ask anything sheet and the New
/// Task screen. They outlive both, so dismissing the sheet, leaving the
/// screen or a refused start keeps what was typed. The request id stays with
/// the draft, so a retried start answers the same Task.
@MainActor
struct AskAnythingDraft {
    var text = ""
    var projectID: String?
    var computerID: String?
    var model: String?
    var effort: AgentReasoningEffort?
    var repo: String?
    /// The branch picked in `repo`; nil starts on its default branch.
    var ref: String?
    /// The Server's repos and each picked repo's branches, read as the pickers need them.
    var repos: [String] = []
    var branches: [String: RepoBranches] = [:]
    var requestID = UUID().uuidString.lowercased()
    var error: String?
    let interaction = ComposerInteraction()
}

extension AuthenticatedHausView {
    /// The list header's compose button under stock bars: the New Task
    /// screen beside a split list, the Ask anything sheet when stacked.
    @ToolbarContentBuilder
    var askAnythingCompose: some ToolbarContent {
        if shellChrome == .stock {
            ToolbarItem(placement: .primaryAction) {
                Button("New Task", systemImage: "square.and.pencil") { router.composeTask() }
            }
        }
    }

    var askAnythingCard: some View {
        AskAnythingCard(composer: askAnythingComposer { router.open(.task(taskID: $0), from: .outside) })
            .task { await loadAskChoices() }
            .task(id: ask.repo) { await loadAskBranches(ask.repo) }
    }

    var newTaskScreen: some View {
        NewTaskScreen(composer: askAnythingComposer { router.openStartedTask($0) })
            .task { await loadAskChoices() }
            .task(id: ask.repo) { await loadAskBranches(ask.repo) }
    }

    /// `onStarted` opens the Task `task.start` answered with.
    private func askAnythingComposer(onStarted: @escaping (String) -> Void) -> AskAnythingComposer {
        let projects = askProjects
        let projectID = AskAnythingPlan.choice(projects.map(\.id), picked: ask.projectID)
        let machines = askMachines
        let preferredMachine = projectID.flatMap { store.projects.project(chatID: $0)?.defaultMachine?.computerID }
        let computerID = AskAnythingPlan.choice(machines.map(\.id), picked: ask.computerID, preferred: preferredMachine)
        let models = askModels
        let model = AskAnythingPlan.choice(models.map(\.id), picked: ask.model)
        let effort = AskAnythingPlan.effort(askCatalogModel(model), picked: ask.effort)
        let repo = ask.repo.flatMap { ask.repos.contains($0) ? $0 : nil }
        let start = AskedTaskStart(
            projectID: projectID,
            computerID: computerID,
            model: model,
            effort: effort,
            repo: repo.map { TaskStartInput.Repo(name: $0, ref: ask.ref) }
        )
        return AskAnythingComposer(
            text: $ask.text,
            interaction: ask.interaction,
            project: AskAnythingPicker(
                id: "Project",
                choices: projects,
                selection: Binding(get: { projectID }, set: { ask.projectID = $0 }),
                empty: "No projects"
            ),
            settings: [
                AskAnythingPicker(
                    id: "Device",
                    choices: machines,
                    selection: Binding(get: { computerID }, set: { ask.computerID = $0 }),
                    empty: "No Device attached",
                    systemImage: "laptopcomputer"
                ),
                AskAnythingPicker(
                    id: "Model",
                    choices: models,
                    selection: Binding(get: { model }, set: { ask.model = $0 }),
                    empty: "No models",
                    systemImage: "sparkles"
                ),
                askEffortPicker(model: model, effort: effort),
                askRepoPicker(repo: repo),
            ] + (repo.map { [askBranchPicker(repo: $0)] } ?? []),
            error: ask.error,
            onSend: { text in await startAskedTask(text, start, onStarted: onStarted) }
        )
    }

    var askProjects: [AskAnythingChoice] {
        let projectChatIDs = AskAnythingPlan.projectChatIDs(chats: store.chats, projects: store.projects.projects)
        return store.chatDestinations.compactMap { destination in
            guard case .channel = destination.kind, let chat = destination.durableChat, projectChatIDs.contains(chat.id)
            else { return nil }
            return AskAnythingChoice(id: chat.id, name: chat.title, appearance: chat.appearance)
        }
    }

    private var askMachines: [AskAnythingChoice] {
        (store.computers ?? []).map { AskAnythingChoice(id: $0.id, name: $0.name ?? "Device") }
    }

    /// The runner's models, one row per model id, in catalog order.
    private var askModels: [AskAnythingChoice] {
        var seen = Set<String>()
        return (store.modelConnections?.runtimeCatalog ?? [])
            .flatMap(\.models)
            .filter { seen.insert($0.id).inserted }
            .map { AskAnythingChoice(id: $0.id, name: $0.label) }
    }

    /// The Devices, model catalog, and Projects the pickers read, each once,
    /// and the Server's repos each time a new Task is begun.
    func loadAskChoices() async {
        guard let serverID = store.activeServer?.id else { return }
        if store.computers == nil || store.modelConnections == nil { await store.loadComputers(serverID: serverID) }
        if store.projects.projects == nil { await store.projects.load() }
        if let repos = await store.loadRepoNames() { ask.repos = repos }
    }

    /// `task.start`, then the new Task. A refusal keeps the draft and says why.
    private func startAskedTask(_ text: String, _ start: AskedTaskStart, onStarted: (String) -> Void) async -> Bool {
        guard let serverID = store.activeServer?.id, let projectID = start.projectID, let model = start.model,
              let input = AskAnythingPlan.task(
                  text: text,
                  projectID: projectID,
                  model: model,
                  reasoningEffort: start.effort,
                  repo: start.repo,
                  computerID: start.computerID,
                  requestID: ask.requestID,
                  serverID: serverID
              )
        else {
            ask.error = "Pick a project and a model first."
            return false
        }
        do {
            let task = try await store.tasks.start(input)
            ask.error = nil
            ask.requestID = UUID().uuidString.lowercased()
            onStarted(task.id)
            return true
        } catch {
            ask.error = AskAnythingPlan.refusal(error)
            return false
        }
    }
}
