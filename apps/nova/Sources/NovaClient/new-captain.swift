import Foundation
import HausAppModel
import HausModels
import HausTransport

@MainActor package final class NewCaptain {
    package struct Choice: Equatable {
        package let id: String
        package let name: String
    }

    package struct ModelChoice: Equatable {
        package let runtimeID: String
        package let runtime: String
        package let model: ComputerModelSummary
    }

    private let client: TRPCClient
    private let scope: ServerScope
    private let agents: [AgentSummary]
    private var loading: Task<Void, Never>?
    package private(set) var projects: [Choice] = []
    package private(set) var machines: [Choice] = []
    package private(set) var models: [ModelChoice] = []
    package private(set) var ready = false
    package private(set) var creating = false
    package private(set) var failure: String?
    package private(set) var name = ""
    package private(set) var about = ""
    package private(set) var projectID: String?
    package private(set) var machineID: String?
    package private(set) var model: ModelChoice?
    private var pickedEffort: AgentReasoningEffort?
    package var changed: () -> Void = {}

    init(_ client: TRPCClient, scope: ServerScope, agents: [AgentSummary]) {
        self.client = client
        self.scope = scope
        self.agents = agents
    }

    package var handle: String { NewCaptain.handle(for: name, taken: Set(agents.map(\.handle))) }

    package var efforts: [AgentReasoningEffort] { model.map { AskAnythingPlan.efforts($0.model) } ?? [] }

    package var effort: AgentReasoningEffort? { AskAnythingPlan.effort(model?.model, picked: pickedEffort) }

    package var canCreate: Bool { !creating && input != nil }

    package var notice: String? {
        if let failure { return failure }
        guard ready else { return "Loading Projects and machines…" }
        if machines.isEmpty { return "No machine available. Attach a device in Settings." }
        if models.isEmpty { return "No models reported by your machines." }
        return nil
    }

    func load() {
        guard let ticket = scope.ticket else { return }
        loading?.cancel()
        loading = Task {
            let settings = SettingsModel(client: client, scope: scope)
            async let catalog: Void = settings.load(serverID: ticket.serverID)
            do {
                let listed = try await client.call(ProjectProcedures.list, ServerScopeInput(serverID: ticket.serverID))
                await catalog
                guard scope.isCurrent(ticket), !Task.isCancelled else { return }
                projects = listed.filter { !$0.archived }.map { Choice(id: $0.id, name: $0.name) }
                machines = (settings.computers ?? []).map { Choice(id: $0.id, name: $0.name ?? "Machine") }
                models = (settings.modelConnections?.runtimeCatalog ?? []).flatMap { runtime in
                    runtime.models.map { ModelChoice(runtimeID: runtime.id, runtime: runtime.label, model: $0) }
                }
                chooseDefaults()
                ready = true
            } catch {
                guard scope.isCurrent(ticket), !Task.isCancelled else { return }
                failure = "Couldn’t load Projects. Close and try again."
            }
            changed()
        }
    }

    package func cancel() {
        loading?.cancel()
        loading = nil
    }

    package func edit(name: String) {
        guard !creating, name != self.name else { return }
        self.name = name
        failure = nil
        changed()
    }

    package func edit(about: String) {
        guard !creating else { return }
        self.about = about
    }

    package func choose(project id: String) {
        guard !creating, projects.contains(where: { $0.id == id }) else { return }
        projectID = id
        changed()
    }

    package func choose(machine id: String) {
        guard !creating, machines.contains(where: { $0.id == id }) else { return }
        machineID = id
        changed()
    }

    package func choose(runtime: String, model id: String) {
        guard !creating, let next = models.first(where: { $0.runtimeID == runtime && $0.model.id == id }) else { return }
        model = next
        changed()
    }

    package func choose(effort: AgentReasoningEffort) {
        guard !creating, efforts.contains(effort) else { return }
        pickedEffort = effort
        changed()
    }

    package func create(onCreated: @escaping (AgentSummary) -> Void) {
        guard let ticket = scope.ticket, !creating, let input else { return }
        creating = true
        failure = nil
        changed()
        Task {
            do {
                let created = try await client.call(AgentProcedures.create, input)
                guard scope.isCurrent(ticket) else { return }
                creating = false
                onCreated(created.agent)
            } catch {
                guard scope.isCurrent(ticket) else { return }
                creating = false
                failure = switch error {
                case let error as TRPCError: error.message
                case let error as TRPCClientError where error.isTransport: "Haus couldn’t be reached. Try again."
                default: "Haus couldn’t create this Captain. Try again."
                }
                changed()
            }
        }
    }

    private var input: CreateAgentInput? {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let summary = about.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, let serverID = scope.serverID, let projectID, let machineID, let model
        else { return nil }
        return CreateAgentInput(
            computerID: machineID, displayName: trimmed, handle: handle, homeProjectID: projectID,
            modelID: model.model.id, reasoningEffort: effort ?? .medium, runtimeID: model.runtimeID,
            serverID: serverID, description: summary.isEmpty ? nil : summary)
    }

    private func chooseDefaults() {
        let anchor = agents.first
        machineID = machines.first { $0.id == anchor?.computerID }?.id ?? machines.first?.id
        model = models.first { $0.runtimeID == anchor?.desiredRuntimeID && $0.model.id == anchor?.desiredModelID }
            ?? models.first
        pickedEffort = anchor?.desiredReasoningEffort
    }

    package static func handle(for name: String, taken: Set<String>) -> String {
        let folded = name.decomposedStringWithCompatibilityMapping.lowercased()
        let allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyz0123456789")
        let slug = folded.unicodeScalars.map { allowed.contains($0) ? Character($0) : "-" }
        let joined = String(slug).split(separator: "-").joined(separator: "-")
        let trimmed = String(joined.prefix(31)).trimmingCharacters(in: CharacterSet(charactersIn: "-"))
        let base = trimmed.isEmpty ? "agent" : trimmed.count == 1 ? trimmed + "-agent" : trimmed
        guard taken.contains(base) || ParticipantHandle.reserved.contains(base) else { return base }
        for suffix in 2..<10_000 {
            let tail = "-\(suffix)"
            let candidate = String(base.prefix(31 - tail.count)) + tail
            if !taken.contains(candidate) { return candidate }
        }
        return "agent-\(taken.count + 1)"
    }
}

extension Conversation {
    package var canCreateCaptain: Bool { server?.role == .owner || server?.role == .admin }

    package func newCaptain() -> NewCaptain? {
        guard canCreateCaptain, scope.ticket != nil else { return nil }
        let draft = NewCaptain(client, scope: scope, agents: sidebar.agents)
        draft.load()
        return draft
    }

    package func openCaptain(_ agent: AgentSummary) {
        sidebar.refresh()
        if let id = agent.captainChatID {
            openingChat = (id, false)
            openListedChat()
        }
        refreshChats()
    }
}
