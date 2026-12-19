import Foundation
import HausModels

/// The latest semantic step of one engaged run. Server activity events carry a category
/// and never raw tool input, so the summary is a short phrase such as "Running a command…".
struct LiveStep: Equatable, Sendable {
    let agentID: String
    let runID: String
    let category: AgentActivityCategory
    let occurredAt: Date
    let position: Int

    init(_ event: AgentActivityEvent) {
        agentID = event.agentID
        runID = event.runID
        category = event.category
        occurredAt = event.occurredAt
        position = event.position
    }

    func names(_ engagement: ChatEngagement) -> Bool {
        engagement.agentID == agentID && engagement.runID == runID
    }

    func precedes(_ event: AgentActivityEvent) -> Bool {
        occurredAt == event.occurredAt ? position <= event.position : occurredAt < event.occurredAt
    }

    var label: String {
        switch category {
        case .startingWork: "Starting work…"
        case .checkingMessages: "Checking messages…"
        case .receivedMessage: "Reading a new message…"
        case .thinking: "Thinking…"
        case .updatingInstructions: "Updating instructions…"
        case .browsing: "Browsing…"
        case .searchingWeb: "Searching the web…"
        case .readingFiles: "Reading files…"
        case .editingFiles: "Editing files…"
        case .runningCommand: "Running a command…"
        case .usingTool: "Using a tool…"
        case .delegating: "Running a sub-agent…"
        case .sendingMessage: "Finishing up…"
        case .working, .unknown: "Working…"
        }
    }
}

extension [LiveStep] {
    /// Keeps one step per engaged run. A started event replaces an older step; the end of
    /// that same step, or of the whole run, returns the run to no step. Late events lose.
    mutating func record(_ event: AgentActivityEvent) -> Bool {
        let index = firstIndex { $0.agentID == event.agentID && $0.runID == event.runID }
        if let index, !self[index].precedes(event) { return false }
        if event.phase == .started, !event.isTerminal {
            let next = LiveStep(event)
            if let index { self[index] = next } else { append(next) }
            return true
        }
        guard let index, event.isTerminal || self[index].category == event.category else { return false }
        remove(at: index)
        return true
    }

    mutating func keep(_ active: [ChatEngagement]) {
        removeAll { step in !active.contains(where: step.names) }
    }
}

extension Conversation {
    /// The live step for a run engaged in the selected Task chat. Other chats keep their
    /// existing strip without a step summary.
    package func liveStep(for run: ChatEngagement) -> String? {
        guard let task = selectedTask, task.chatID == run.chatID, run.chatID == chatID else { return nil }
        return engagements.steps.first(where: { $0.names(run) })?.label ?? "Working…"
    }

    /// A Task's Agent may not be listed among the viewer's Captains; its turn stays reachable.
    package func turnAgentName(_ run: ChatEngagement) -> String? {
        if let name = agentName(run.agentID) { return name }
        guard let task = selectedTask, task.chatID == run.chatID else { return nil }
        return task.agentID == run.agentID ? "Task Agent" : "Agent"
    }

    /// Runs whose turn details this chat can open, earliest first.
    package var inspectableRuns: [ChatEngagement] {
        engagedRuns.filter { turnAgentName($0) != nil }
    }
}
