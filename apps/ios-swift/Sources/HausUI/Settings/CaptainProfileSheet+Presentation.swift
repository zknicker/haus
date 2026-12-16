import Foundation
import HausModels

/// One Captain as its profile sheet shows it (desktop `captain-profile-form.tsx`).
/// Owners and Admins edit; a Member reads every cell as a fact.
public struct CaptainProfilePresentation: Hashable, Sendable {
    public let agent: SettingsAgent
    public let canEdit: Bool
    /// The color an Owner or Admin chose; nil when the colour is derived.
    public let automaticColor: String
    public let chosenColor: String?
    /// What the Captain wears now: the choice, the avatar's, or the hashed one.
    public let resolvedColor: String
    public let home: CaptainProfileChoice?
    public let projects: [CaptainProfileChoice]
    public let machineID: String
    public let machines: [CaptainMachineChoice]
    /// `Dec 7, 2026 by Zach`, or the date alone.
    public let created: String
    public let wakePause: AgentWakePausePresentation?

    public init(
        agent: SettingsAgent,
        canEdit: Bool,
        chosenColor: String?,
        automaticColor: String? = nil,
        resolvedColor: String,
        home: CaptainProfileChoice?,
        projects: [CaptainProfileChoice],
        machineID: String,
        machines: [CaptainMachineChoice],
        created: String,
        wakePause: AgentWakePausePresentation? = nil
    ) {
        self.agent = agent
        self.canEdit = canEdit
        self.automaticColor = automaticColor ?? resolvedColor
        self.chosenColor = chosenColor
        self.resolvedColor = resolvedColor
        self.home = home
        self.projects = projects
        self.machineID = machineID
        self.machines = machines
        self.created = created
        self.wakePause = wakePause
    }

    /// The preset name or custom hex value, `Automatic` when derived.
    public var colorLabel: String {
        guard chosenColor != nil else { return "Automatic" }
        return agentColorPresets.first { $0.hex == resolvedColor }?.label ?? resolvedColor.uppercased()
    }

    /// `Opus 4 · Medium`, as desktop's Model cell reads.
    public var modelLabel: String {
        guard let configuration = agent.runtimeConfiguration else { return agent.model }
        return "\(configuration.desiredModelLabel) · \(configuration.desired.reasoningEffort.displayName)"
    }

    public var machine: CaptainMachineChoice {
        machines.first { $0.id == machineID }
            ?? CaptainMachineChoice(id: machineID, name: "Device unavailable", isOnline: false)
    }
}

public struct CaptainProfileChoice: Identifiable, Hashable, Sendable {
    public let id: String
    public let name: String

    public init(id: String, name: String) {
        self.id = id
        self.name = name
    }
}

public struct CaptainMachineChoice: Identifiable, Hashable, Sendable {
    public let id: String
    public let name: String
    public let isOnline: Bool

    public init(id: String, name: String, isOnline: Bool) {
        self.id = id
        self.name = name
        self.isOnline = isOnline
    }
}

/// A Machine change the Server has not finished, as desktop's
/// `pendingMachineText` says it.
enum CaptainMachineCopy {
    static func pending(_ change: AgentMachineChange, from: String, machines: [CaptainMachineChoice]) -> String {
        let target = machines.first { $0.id == change.computerID }?.name ?? "another device"
        switch change.waitingFor {
        case .turn: return "Moving to \(target) when this turn ends."
        case .script: return "Moving to \(target) once a reminder check finishes on \(from)."
        case .drive: return "Moving to \(target) once \(from) pushes its Drive folder."
        case .machine: return "Moving to \(target) when \(from) is back online."
        }
    }

    static func confirmation(agent: String, from: CaptainMachineChoice, to: String) -> String {
        let stays = "Worktrees and uncommitted work stay on \(from.name)."
        if from.isOnline {
            return "\(agent) will use \(to) for its tools in every chat from its next turn. \(stays)"
        }
        return "\(from.name) is offline. Move now and \(agent) uses \(to) from its next turn, starting from its last synced Drive: edits \(from.name) hasn\u{2019}t pushed stay there, and Haus won\u{2019}t merge them. Or wait, and \(agent) moves once \(from.name) is back and has pushed. \(stays)"
    }
}

/// The profile's writes, each bound to the one Captain the sheet shows.
public struct CaptainProfileActions: Sendable {
    public let saveIdentity: @MainActor @Sendable (_ name: String, _ description: String, _ change: CaptainHandleChange?) async throws -> Void
    public let loadVoice: @MainActor @Sendable () async throws -> AgentConversationStyle
    public let saveVoice: @MainActor @Sendable (_ style: String??, _ emoji: String??) async throws -> AgentConversationStyle
    public let setColor: @MainActor @Sendable (String?) async throws -> Void
    public let setHome: @MainActor @Sendable (_ projectID: String) async throws -> Void
    public let loadMachine: @MainActor @Sendable () async throws -> AgentMachine
    public let setMachine: @MainActor @Sendable (_ computerID: String, _ fromLastSynced: Bool) async throws -> AgentMachine
    public let saveRuntime: @MainActor @Sendable (AgentRuntimeConfiguration) async throws -> Void
    public let saveAvatar: @MainActor @Sendable (AvatarImagePayload) async throws -> Void
    public let generateAvatar: @MainActor @Sendable (_ concept: String) async throws -> AvatarImagePayload
    public let restart: @MainActor @Sendable () async throws -> Void
    public let reset: @MainActor @Sendable (AgentResetKind) async throws -> Void
    public let delete: @MainActor @Sendable () async throws -> Void

    public init(
        saveIdentity: @escaping @MainActor @Sendable (String, String, CaptainHandleChange?) async throws -> Void,
        loadVoice: @escaping @MainActor @Sendable () async throws -> AgentConversationStyle,
        saveVoice: @escaping @MainActor @Sendable (String??, String??) async throws -> AgentConversationStyle,
        setColor: @escaping @MainActor @Sendable (String?) async throws -> Void,
        setHome: @escaping @MainActor @Sendable (String) async throws -> Void,
        loadMachine: @escaping @MainActor @Sendable () async throws -> AgentMachine,
        setMachine: @escaping @MainActor @Sendable (String, Bool) async throws -> AgentMachine,
        saveRuntime: @escaping @MainActor @Sendable (AgentRuntimeConfiguration) async throws -> Void,
        saveAvatar: @escaping @MainActor @Sendable (AvatarImagePayload) async throws -> Void,
        generateAvatar: @escaping @MainActor @Sendable (String) async throws -> AvatarImagePayload,
        restart: @escaping @MainActor @Sendable () async throws -> Void,
        reset: @escaping @MainActor @Sendable (AgentResetKind) async throws -> Void,
        delete: @escaping @MainActor @Sendable () async throws -> Void
    ) {
        self.saveIdentity = saveIdentity
        self.loadVoice = loadVoice
        self.saveVoice = saveVoice
        self.setColor = setColor
        self.setHome = setHome
        self.loadMachine = loadMachine
        self.setMachine = setMachine
        self.saveRuntime = saveRuntime
        self.saveAvatar = saveAvatar
        self.generateAvatar = generateAvatar
        self.restart = restart
        self.reset = reset
        self.delete = delete
    }
}
