import Foundation
import HausAppModel
import HausModels
import HausTransport

@MainActor package final class Home {
    package enum Picker: Int32, CaseIterable {
        case project, machine, model, effort, repo, branch

        package var title: String {
            switch self {
            case .project: "Project"
            case .machine: "Machine"
            case .model: "Model"
            case .effort: "Effort"
            case .repo: "Repository"
            case .branch: "Branch"
            }
        }
    }

    package struct Option {
        package let id: String?
        package let name: String
        package var enabled = true
    }

    private let client: TRPCClient
    private let scope: ServerScope
    private var settings: SettingsModel?
    private var projects: [Project] = []
    private var models: [ComputerModelSummary] = []
    private var repos: [String] = []
    private var branches: [String] = []
    private var choices: [Picker: String] = [:]
    private var previous: TaskStartInput?
    private var loading: Task<Void, Never>?
    private var readingBranches: Task<Void, Never>?
    package private(set) var prompt = ""
    package private(set) var submitting = false
    package private(set) var failure: String?
    private var projectReadFailed = false
    package var ready: Bool { settings != nil }
    var changed: () -> Void = {}

    init(_ client: TRPCClient, scope: ServerScope) {
        self.client = client
        self.scope = scope
    }

    func refresh(chats: [ChatSummary]) {
        guard let ticket = scope.ticket else { return }
        loading?.cancel()
        loading = Task {
            let input = ServerScopeInput(serverID: ticket.serverID)
            let fresh = SettingsModel(client: client, scope: scope)
            async let catalog: Void = fresh.load(serverID: ticket.serverID)
            async let repositories = client.call(RepoProcedures.list, input)
            do {
                let available = try await client.call(ProjectProcedures.list, input)
                await catalog
                guard scope.isCurrent(ticket), !Task.isCancelled else { return }
                settings = fresh
                projectReadFailed = false
                let eligible = AskAnythingPlan.projectChatIDs(chats: chats, projects: available)
                projects = chats.filter { eligible.contains($0.id) }.compactMap { chat in
                    available.first { $0.id == chat.id }
                }
                var seen = Set<String>()
                models = (settings?.modelConnections?.runtimeCatalog ?? []).flatMap(\.models)
                    .filter { seen.insert($0.id).inserted }
                    .sorted { connected($0) && !connected($1) }
                changed()
                do {
                    let list = try await repositories
                    guard scope.isCurrent(ticket), !Task.isCancelled else { return }
                    repos = list.repos.map(\.repository)
                } catch {
                    guard !Task.isCancelled else { return }
                    print("Repository list failed", error.localizedDescription)
                }
            } catch {
                guard scope.isCurrent(ticket), !Task.isCancelled else { return }
                projectReadFailed = true
            }
            changed()
        }
    }

    func reset() {
        loading?.cancel()
        readingBranches?.cancel()
        settings = nil
        projects = []
        models = []
        repos = []
        projectReadFailed = false
        submitting = false
        clearDraft()
    }

    private func clearDraft() {
        prompt = ""
        previous = nil
        choices = [:]
        branches = []
        failure = nil
    }

    private func connected(_ model: ComputerModelSummary) -> Bool {
        let provider = ModelProvider.forModel(model.id)
        return settings?.modelConnections?.connections.contains { $0.enabled && $0.provider == provider }
            == true
    }

    package func options(_ picker: Picker) -> [Option] {
        switch picker {
        case .project: projects.map { Option(id: $0.id, name: $0.name) }
        case .machine: (settings?.computers ?? []).map { Option(id: $0.id, name: $0.name ?? "Machine") }
        case .model: models.map { Option(id: $0.id, name: $0.label, enabled: connected($0)) }
        case .effort:
            (model.map(AskAnythingPlan.efforts) ?? []).map {
                Option(id: $0.rawValue, name: $0.rawValue.capitalized)
            }
        case .repo:
            [Option(id: nil, name: "No repo")] + repos.map { Option(id: $0, name: $0) }
        case .branch: branches.map { Option(id: $0, name: $0) }
        }
    }

    private var project: Project? { projects.first { $0.id == choices[.project] } ?? projects.first }
    private var model: ComputerModelSummary? { models.first { $0.id == choices[.model] } ?? models.first }
    private var effort: AgentReasoningEffort? {
        AskAnythingPlan.effort(model, picked: choices[.effort].flatMap(AgentReasoningEffort.init(rawValue:)))
    }

    package func selected(_ picker: Picker) -> Option? {
        let id: String?
        switch picker {
        case .project: id = project?.id
        case .machine:
            id = AskAnythingPlan.choice(
                (settings?.computers ?? []).map(\.id), picked: choices[picker],
                preferred: project?.defaultMachine?.computerID)
        case .model: id = model?.id
        case .effort: id = effort?.rawValue
        case .repo: id = choices[picker]
        case .branch: id = choices[picker] ?? branches.first
        }
        return options(picker).first { $0.id == id }
    }

    package var notice: String? {
        if let failure { return failure }
        if projectReadFailed { return "Couldn’t load Projects. Reload to try again." }
        guard ready else { return "Loading Projects and models…" }
        if selected(.repo) == nil { return "Repository unavailable. Choose another or select No repo." }
        if project == nil { return "Join a Project to start a Task." }
        if selected(.machine) == nil { return "No Machine available." }
        if model.map(connected) != true { return "Connect a model in Haus to start a Task." }
        return nil
    }

    package func label(_ picker: Picker) -> String {
        selected(picker)?.name ?? (picker == .branch ? "Default branch" : picker.title)
    }

    package func choose(_ picker: Picker, id: String?) {
        guard !submitting, options(picker).contains(where: { $0.enabled && $0.id == id }) else { return }
        if choices[picker] == id { return }
        choices[picker] = id
        if picker == .repo {
            choices[.branch] = nil
            branches = []
            readingBranches?.cancel()
            if let id, let ticket = scope.ticket {
                readingBranches = Task {
                    do {
                        let listing = try await client.call(
                            RepoProcedures.branches,
                            RepoBranchesInput(repository: id, serverID: ticket.serverID))
                        guard scope.isCurrent(ticket), choices[.repo] == id, !Task.isCancelled else { return }
                        branches = listing.names
                        changed()
                    } catch {
                        if !Task.isCancelled { print("Branches unavailable", error.localizedDescription) }
                    }
                }
            }
        }
        changed()
    }

    package func edit(_ text: String) {
        guard !submitting, text != prompt else { return }
        let redraw = prompt.isEmpty != text.isEmpty || failure != nil
        let enabled = canStart
        prompt = text
        failure = nil
        if redraw || enabled != canStart { changed() }
    }

    package var canStart: Bool { !submitting && input(requestID: "") != nil }

    private func input(requestID: String) -> TaskStartInput? {
        guard let serverID = scope.serverID, let project, let machine = selected(.machine)?.id,
            let model, connected(model), selected(.repo) != nil
        else { return nil }
        let repo = choices[.repo].map {
            TaskStartInput.Repo(name: $0, ref: choices[.branch] == branches.first ? nil : choices[.branch])
        }
        return AskAnythingPlan.task(
            text: prompt, projectID: project.id, model: model.id,
            reasoningEffort: effort, repo: repo, computerID: machine, requestID: requestID, serverID: serverID
        )
    }

    func submit(onStarted: @escaping (TaskRecord) -> Void) {
        guard let ticket = scope.ticket, !submitting,
            let input = Self.request(retrying: previous, make: input)
        else { return }
        previous = input
        submitting = true
        failure = nil
        changed()
        Task {
            do {
                let answer = try await client.call(TaskProcedures.start, input)
                guard scope.isCurrent(ticket) else { return }
                submitting = false
                clearDraft()
                if answer.task.chatID != nil {
                    onStarted(answer.task)
                } else {
                    failure = "Task created without a chat. Reload to check its status."
                    changed()
                }
            } catch {
                guard scope.isCurrent(ticket) else { return }
                submitting = false
                failure = AskAnythingPlan.refusal(error)
                changed()
            }
        }
    }

    // The Server answers a repeated request ID with its original Task even if the prompt changed.
    static func request(retrying previous: TaskStartInput?, make: (String) -> TaskStartInput?)
        -> TaskStartInput?
    {
        if let previous, make(previous.requestID) == previous { return previous }
        return make(UUID().uuidString)
    }
}
