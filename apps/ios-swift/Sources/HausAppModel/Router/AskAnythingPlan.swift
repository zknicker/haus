import HausModels
import HausTransport

/// "Ask anything" starts a Task: the text is its first message, on the picked
/// Machine with the picked model and effort, in the picked repo and branch.
/// Mirrors the web App's `planHomeTask`.
public enum AskAnythingPlan {
    public static func task(
        text: String,
        projectID: String,
        model: String,
        reasoningEffort: AgentReasoningEffort? = nil,
        repo: TaskStartInput.Repo? = nil,
        computerID: String?,
        requestID: String,
        serverID: String
    ) -> TaskStartInput? {
        TaskStartInput(
            computerID: computerID,
            model: model,
            projectID: projectID,
            prompt: text,
            reasoningEffort: reasoningEffort,
            repo: repo,
            requestID: requestID,
            serverID: serverID
        )
    }

    /// The efforts a Task can pick on this model, desktop's `homeEfforts`.
    public static func efforts(_ model: ComputerModelSummary) -> [AgentReasoningEffort] {
        modelReasoningEfforts(model).filter { $0 != .default }
    }

    /// The pick when the model offers it, else the model's default, else its
    /// first; nil for no model. Desktop's `homeEffort`.
    public static func effort(_ model: ComputerModelSummary?, picked: AgentReasoningEffort?) -> AgentReasoningEffort? {
        guard let model else { return nil }
        let efforts = efforts(model)
        if let picked, efforts.contains(picked) { return picked }
        let fallback = modelDefaultReasoningEffort(model)
        return efforts.first { $0 == fallback } ?? efforts.first
    }

    /// The pick still listed, else `preferred` when listed, else the first.
    public static func choice(_ ids: [String], picked: String?, preferred: String? = nil) -> String? {
        if let picked, ids.contains(picked) { return picked }
        if let preferred, ids.contains(preferred) { return preferred }
        return ids.first
    }

    /// The Channels a Task can start in, as the web App's Home composer offers
    /// them: joined, not `#all`, and backed by a live `project.list` record.
    public static func projectChatIDs(chats: [ChatSummary], projects: [Project]?) -> Set<String> {
        let live = Set((projects ?? []).filter { !$0.archived && !$0.isHaus }.map(\.chatID))
        return Set(chats.filter { $0.kind == .channel && !$0.isAll && $0.archivedAt == nil && live.contains($0.id) }.map(\.id))
    }

    /// A refused `task.start` in the Server's own words, as the web App shows it.
    public static func refusal(_ error: Error) -> String {
        switch error {
        case let error as TRPCError: error.message
        case let error as TRPCClientError where error.isTransport: "Haus couldn't be reached. Check your connection and try again."
        case is TRPCClientError: "Haus couldn't start this Task. Try again."
        default: error.localizedDescription
        }
    }
}
