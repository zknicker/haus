import HausModels
import SwiftUI

/// The one Captain profile (desktop `captain-profile-modal.tsx`): a large
/// sheet titled "Captain" with the photo and name on top, then a flat list of
/// cells whose values are their triggers. Name, Description, Conversation
/// style, color and Signature emoji wait for Save. Project, Machine and Model
/// apply as they change. Every entry point opens it through
/// `openCaptainProfile`.
public struct CaptainProfileSheet: View {
    private let profile: CaptainProfilePresentation?
    private let actions: CaptainProfileActions
    private let automations: AgentAutomationsActions?
    private let viewerZone: TimeZone
    private let stoppedClaims: AgentStoppedClaimsActions
    private let onOpenTasks: () -> Void

    public init(
        profile: CaptainProfilePresentation?,
        actions: CaptainProfileActions,
        automations: AgentAutomationsActions?,
        viewerZone: TimeZone,
        stoppedClaims: AgentStoppedClaimsActions,
        onOpenTasks: @escaping () -> Void
    ) {
        self.profile = profile
        self.actions = actions
        self.automations = automations
        self.viewerZone = viewerZone
        self.stoppedClaims = stoppedClaims
        self.onOpenTasks = onOpenTasks
    }

    public var body: some View {
        Group {
            if let profile {
                CaptainProfileForm(
                    profile: profile,
                    actions: actions,
                    automations: automations,
                    viewerZone: viewerZone,
                    stoppedClaims: stoppedClaims,
                    onOpenTasks: onOpenTasks
                )
                .id(profile.agent.id)
            } else {
                NavigationStack {
                    Color.clear
                        .navigationTitle("Captain")
                        .hausInlineNavigationTitle()
                }
            }
        }
        .presentationDetents([.large])
    }
}

enum CaptainProfileRoute: Hashable {
    case description
    case conversationStyle
    case signatureEmoji
    case model
    case automations
}

struct CaptainProfileForm: View {
    let profile: CaptainProfilePresentation
    let actions: CaptainProfileActions
    let automations: AgentAutomationsActions?
    let viewerZone: TimeZone
    let stoppedClaims: AgentStoppedClaimsActions
    let onOpenTasks: () -> Void

    @Environment(\.dismiss) var dismiss
    @Environment(\.captainStop) var captainStop
    @State var path: [CaptainProfileRoute] = []
    @State var name: String
    @State var handle: String
    @State private var confirmingRename = false
    @State var colorDraft: String??
    @State private var originalHandle: String
    @State var description: String
    @State var voice: AgentConversationStyle?
    @State var style: String?
    @State var emoji: String??
    @State var machine: AgentMachine?
    @State var isSaving = false
    @State var isApplying = false
    @State var failure: String?
    @State var machineTarget: CaptainMachineChoice?
    @State var confirmation: CaptainProfileConfirmation?
    @State var stopTarget: CaptainStopTarget?
    @State private var stoppedClaimsState = AgentStoppedClaimsState.loading

    init(
        profile: CaptainProfilePresentation,
        actions: CaptainProfileActions,
        automations: AgentAutomationsActions?,
        viewerZone: TimeZone,
        stoppedClaims: AgentStoppedClaimsActions,
        onOpenTasks: @escaping () -> Void
    ) {
        self.profile = profile
        self.actions = actions
        self.automations = automations
        self.viewerZone = viewerZone
        self.stoppedClaims = stoppedClaims
        self.onOpenTasks = onOpenTasks
        _originalHandle = State(initialValue: profile.agent.handle)
        _handle = State(initialValue: "@" + profile.agent.handle)
        _name = State(initialValue: profile.agent.displayName)
        _description = State(initialValue: profile.agent.description)
    }

    var previewHex: String {
        (colorDraft ?? profile.chosenColor) ?? profile.automaticColor
    }

    var agent: SettingsAgent { profile.agent }

    var body: some View {
        confirmations(stack)
            .alert("Rename Captain?", isPresented: $confirmingRename) {
                Button("Cancel", role: .cancel) {}
                Button("Rename") { Task { await save() } }
            } message: {
                Text(rename.message)
            }
            .interactiveDismissDisabled(hasChanges)
            .loadsStoppedClaims(agentID: agent.id, actions: stoppedClaims, into: $stoppedClaimsState)
            .task(id: agent.id) { await loadOwnerReads() }
    }

    private var stack: some View {
        NavigationStack(path: $path) {
            List {
                CaptainProfileHeader(
                    agent: agent,
                    canEdit: profile.canEdit,
                    name: $name,
                    handle: $handle,
                    saveAvatar: actions.saveAvatar,
                    generateAvatar: actions.generateAvatar
                )
                .environment(\.captainAvatarOverride, AgentTint(hex: previewHex).color)
                .listRowSeparator(.hidden)
                .listRowBackground(Color.clear)

                if profile.canEdit, !rename.valid {
                    Text("Use a name up to 80 characters and an available handle of 2–31 letters, numbers or hyphens.")
                        .hausFont(.metadata)
                }

                if let wakePause = profile.wakePause {
                    AgentWakePauseNotice(pause: wakePause)
                        .listRowSeparator(.hidden)
                        .listRowBackground(Color.clear)
                }

                Section { cells }

                AgentStoppedClaimsSection(state: stoppedClaimsState) { item in
                    stoppedClaims.open(item)
                    dismiss()
                }

                if let failure {
                    Text(failure)
                        .hausFont(.metadata)
                        .foregroundStyle(HausPlatformColor.critical)
                        .listRowSeparator(.hidden)
                        .listRowBackground(Color.clear)
                }

                if profile.canEdit {
                    Button("Delete Captain", role: .destructive) { confirmation = .delete }
                        .hausFont(.chrome)
                        .foregroundStyle(HausPlatformColor.dangerSoft)
                        .listRowSeparator(.hidden)
                        .listRowBackground(Color.clear)
                }
            }
            .listStyle(.plain)
            .scrollContentBackground(.hidden)
            .background(HausPlatformColor.canvas)
            .navigationTitle("Captain")
            .hausInlineNavigationTitle()
            .toolbar { toolbar }
            .navigationDestination(for: CaptainProfileRoute.self, destination: destination)
        }
    }

    @ToolbarContentBuilder
    private var toolbar: some ToolbarContent {
        ToolbarItem(placement: .cancellationAction) {
            Button(profile.canEdit ? "Cancel" : "Done") { dismiss() }
        }
        if profile.canEdit {
            ToolbarItemGroup(placement: .primaryAction) {
                actionsMenu
                Button {
                    if rename.changed { confirmingRename = true }
                    else { Task { await save() } }
                } label: {
                    if isSaving { ProgressView() } else { Text("Save") }
                }
                .disabled(!canSave)
            }
        }
    }

    var rename: CaptainRename {
        CaptainRename(previousName: agent.displayName, previousHandle: originalHandle, name: name, handle: handle)
    }

    var identityChanged: Bool {
        rename.changed || description != agent.description
    }

    var voiceChanged: Bool {
        guard let voice else { return false }
        let styleChanged = style.map { $0 != (voice.conversationStyle ?? "") } ?? false
        let emojiChanged = emoji.map { $0 != voice.signatureEmoji } ?? false
        return styleChanged || emojiChanged
    }

    var hasChanges: Bool { identityChanged || voiceChanged || (colorDraft ?? profile.chosenColor) != profile.chosenColor }

    private var canSave: Bool {
        profile.canEdit
            && hasChanges
            && rename.valid
            && description.trimmingCharacters(in: .whitespacesAndNewlines).count <= CaptainTextLimit.description
            && (style ?? "").trimmingCharacters(in: .whitespacesAndNewlines).count <= CaptainTextLimit.conversationStyle
            && !isSaving
    }

    private func save() async {
        guard canSave else { return }
        isSaving = true
        failure = nil
        defer { isSaving = false }
        do {
            if identityChanged {
                let draft = rename
                try await actions.saveIdentity(draft.name, description, draft.handleChange)
                originalHandle = draft.handle
            }
            if let colorDraft, colorDraft != profile.chosenColor {
                try await actions.setColor(colorDraft)
            }
            if voiceChanged, let voice {
                let styleChange: String?? = style.flatMap { $0 == (voice.conversationStyle ?? "") ? nil : .some($0.nilIfBlank) }
                let emojiChange: String?? = emoji.flatMap { $0 == voice.signatureEmoji ? nil : .some($0) }
                self.voice = try await actions.saveVoice(styleChange, emojiChange)
            }
            dismiss()
        } catch {
            failure = error.localizedDescription
        }
    }

    /// Conversation style and the Machine change are Owner and Admin reads;
    /// a Member's sheet never asks for them.
    private func loadOwnerReads() async {
        guard profile.canEdit else { return }
        async let voiceRead = try? actions.loadVoice()
        async let machineRead = try? actions.loadMachine()
        voice = await voiceRead
        machine = await machineRead
    }
}

enum CaptainTextLimit {
    static let description = 280
    static let conversationStyle = 2000
}

private extension String {
    var nilIfBlank: String? {
        trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? nil : self
    }
}
