import Foundation
import HausModels

package struct ChatTypist: Equatable, Sendable {
    package let id: String
    package let name: String
    package let avatar: String?

    package static func label(for names: [String]) -> String? {
        guard let first = names.first else { return nil }
        if names.count == 1 { return "\(first) is typing" }
        if names.count == 2 { return "\(first) and \(names[1]) are typing" }
        let others = names.count - 2
        return "\(first), \(names[1]), and \(others) \(others == 1 ? "other" : "others") are typing"
    }
}

package enum ChatEngagementFace: String, Sendable {
    case thinking = "🤔", reading = "🧐", searching = "🤓", browsing = "🫣", editing = "😤"
    case command = "🫡", tool = "🙂‍↕️", failed = "😵‍💫", reply = "😊", read = "👀"

    package var hasPriority: Bool { self == .reply || self == .read || self == .failed }

    init?(activity: AgentActivityEvent) {
        if activity.phase == .failed { self = .failed; return }
        guard activity.phase == .started else { return nil }
        switch activity.category {
        case .readingFiles: self = .reading
        case .searchingWeb: self = .searching
        case .browsing: self = .browsing
        case .editingFiles: self = .editing
        case .runningCommand: self = .command
        case .usingTool: self = .tool
        default: return nil
        }
    }
}

struct ChatActivity {
    let input: ChatScopeInput?
    let activation = UUID()
    private(set) var hasSnapshot = false
    private(set) var active: [ChatEngagement] = [] { didSet { steps.keep(active) } }
    private(set) var steps: [LiveStep] = []
    private var holds: [ChatTypingHold] = []
    private var order: [String] = []
    private var readEvents: [ChatEngagementEvent]?
    private var faces: [ChatEngagementFace] = []

    init(_ input: ChatScopeInput? = nil) { self.input = input }

    var nextExpiry: Date? { holds.map(\.expiresAt).min() }

    var agentIDs: [String] { order }

    mutating func takeFaces() -> [ChatEngagementFace] {
        defer { faces.removeAll() }
        return faces
    }

    mutating func beginSnapshot() { readEvents = [] }

    mutating func cancelSnapshot() { readEvents = nil }

    @discardableResult mutating func replace(_ snapshot: ChatEngagements) -> Bool {
        hasSnapshot = true
        var recovered = snapshot.engagements.filter { $0.chatID == input?.chatID }
        for event in readEvents ?? [] {
            if let next = current(event, in: recovered) { recovered = next }
        }
        let appeared = recovered.contains { !active.engages(agentID: $0.agentID, runID: $0.runID) }
        if appeared { faces.append(.thinking) }
        readEvents = nil
        active = recovered
        return reorder() || appeared
    }

    @discardableResult mutating func apply(_ event: ChatEngagementEvent, messages: [ChatMessage], now: Date) -> Bool {
        guard event.serverID == input?.serverID, event.chatID == input?.chatID else { return false }
        readEvents?.append(event)
        guard let next = current(event, in: active) else { return false }
        active = next
        let previousFaces = faces.count
        let previousHolds = holds.count
        switch event.kind {
        case .started:
            holds.removeAll { event.names($0.engagement) }
            faces.append(.thinking)
        case .ended(.sent):
            if let hold = ChatTypingHold.hold(for: event, messages: messages, now: now) { holds.append(hold) }
            else { faces.append(.reply) }
        case .ended(.settled):
            let wroteHere = messages.contains {
                guard $0.runID == event.runID, case .agent(let id, _) = $0.author else { return false }
                return id == event.agentID
            }
            if !wroteHere { faces.append(.read) }
        case .ended(.interrupted): break
        }
        return reorder() || faces.count != previousFaces || holds.count != previousHolds
    }

    @discardableResult mutating func release(messages: [ChatMessage], now: Date) -> Bool {
        let previous = holds.count
        holds.removeAll { $0.isReleased(messages: messages, now: now) }
        let released = holds.count != previous
        if released { faces.append(.reply) }
        return reorder() || released
    }

    mutating func work(_ event: AgentActivityEvent) -> Bool {
        guard event.serverID == input?.serverID, active.engages(agentID: event.agentID, runID: event.runID),
            let face = ChatEngagementFace(activity: event) else { return false }
        faces.append(face)
        return true
    }

    /// Records the run's current step. Returns whether the visible summary changed.
    @discardableResult mutating func step(_ event: AgentActivityEvent) -> Bool {
        guard event.serverID == input?.serverID, active.engages(agentID: event.agentID, runID: event.runID)
        else { return false }
        let previous = steps.first { $0.agentID == event.agentID && $0.runID == event.runID }?.label
        guard steps.record(event) else { return false }
        return steps.first(where: { $0.agentID == event.agentID && $0.runID == event.runID })?.label != previous
    }

    private func current(_ event: ChatEngagementEvent, in roster: [ChatEngagement]) -> [ChatEngagement]? {
        if case .ended = event.kind,
            roster.contains(where: { event.names($0) && $0.startedAt > event.emittedAt }) { return nil }
        return roster.applying(event)
    }

    private mutating func reorder() -> Bool {
        let shown = active.withHeld(holds).map(\.agentID)
        var present = Set(shown)
        var next = order.filter { present.remove($0) != nil }
        next += shown.filter { present.remove($0) != nil }
        guard next != order else { return false }
        order = next
        return true
    }
}

extension Conversation {
    package var chatTypists: [ChatTypist] {
        engagements.agentIDs.compactMap { id in
            guard let agent = sidebar.agents.first(where: { $0.id == id }) else { return nil }
            return ChatTypist(id: id, name: agent.displayName, avatar: agent.avatarURL)
        }
    }

    package var hasEngagementSnapshot: Bool { engagements.hasSnapshot }
    package var isHoldingEngagementForReply: Bool { engagements.nextExpiry != nil }

    package func takeEngagementFaces() -> [ChatEngagementFace] { engagements.takeFaces() }

    func applyEngagedWork(_ event: AgentActivityEvent) {
        let face = engagements.work(event)
        let step = selectedTask != nil && engagements.step(event)
        if face || step { changed() }
    }

    func applyEngagement(_ event: ChatEngagementEvent) {
        let updated = engagements.apply(event, messages: messages ?? [], now: Date())
        scheduleEngagementExpiry()
        if updated { changed() }
    }

    func releaseEngagements(in input: ChatScopeInput, messages: [ChatMessage]) {
        guard engagements.input == input else { return }
        engagements.release(messages: messages, now: Date())
        scheduleEngagementExpiry()
    }

    private func scheduleEngagementExpiry() {
        engagementExpiry?.cancel()
        engagementExpiry = nil
        guard let expiry = engagements.nextExpiry else { return }
        let delay = max(0, expiry.timeIntervalSinceNow)
        engagementExpiry = Task { [weak self] in
            try? await Task.sleep(for: .seconds(delay))
            guard let self, !Task.isCancelled else { return }
            let updated = engagements.release(messages: messages ?? [], now: Date())
            scheduleEngagementExpiry()
            if updated { changed() }
        }
    }
}
