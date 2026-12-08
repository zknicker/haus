import HausModels
import SwiftUI

/// The sheet's `…` menu (desktop's Actions: Stop, Restart, Start fresh
/// session, Full reset), the screens its cells push, and the confirmations
/// that guard Delete, Full reset and a Machine change.
extension CaptainProfileForm {
    var actionsMenu: some View {
        Menu {
            Section {
                if let phase = captainStop?.phase(agent.id) {
                    Button(CaptainStopCopy.title(phase), systemImage: CaptainStopCopy.systemImage(phase)) {
                        stopTarget = CaptainStopTarget(id: agent.id, name: agent.displayName)
                    }
                    .disabled(!CaptainStopCopy.isActionable(phase))
                }
                Button("Restart", systemImage: "arrow.clockwise") { apply { try await actions.restart() } }
                Button("Start Fresh Session", systemImage: "sparkles") { apply { try await actions.reset(.session) } }
            }
            Section {
                Button("Full Reset", systemImage: "arrow.counterclockwise", role: .destructive) {
                    confirmation = .fullReset
                }
            }
        } label: {
            Label("Actions", systemImage: "ellipsis")
        }
        .disabled(isApplying)
    }

    @ViewBuilder
    func destination(_ route: CaptainProfileRoute) -> some View {
        switch route {
        case .description:
            DescriptionEditorView(
                title: "Description",
                value: description,
                limit: CaptainTextLimit.description,
                confirmTitle: "Done",
                onSave: { next in
                    description = next
                    path.removeLast()
                }
            )
        case .conversationStyle:
            DescriptionEditorView(
                title: "Conversation style",
                value: style ?? voice?.conversationStyle ?? "",
                limit: CaptainTextLimit.conversationStyle,
                placeholder: "Default",
                footer: "Adds a voice on top of the Captain\u{2019}s default personality. The Captain can also change this when you ask it to.",
                confirmTitle: "Done",
                onSave: { next in
                    style = next
                    path.removeLast()
                }
            )
        case .signatureEmoji:
            signatureEmojiPicker
        case .model:
            if let configuration = agent.runtimeConfiguration {
                AgentRuntimeConfigurationView(configuration: configuration, onSave: actions.saveRuntime)
            }
        case .automations:
            if let automations {
                AgentAutomationsView(
                    agentID: agent.id,
                    agentName: agent.displayName,
                    actions: automations,
                    viewerZone: viewerZone,
                    onOpenChat: { chatID in
                        automations.openChat(chatID)
                        dismiss()
                    }
                )
            }
        }
    }

    @ViewBuilder
    private var signatureEmojiPicker: some View {
        #if os(iOS)
        EmojiPickerView(
            catalog: .shared,
            frequent: FrequentEmoji().ordered(),
            onPick: { picked in
                emoji = .some(picked == CaptainSignatureEmoji.fallback ? nil : picked)
                path.removeLast()
            },
            onBack: { path.removeLast() }
        )
        .toolbar(.hidden, for: .navigationBar)
        #else
        Text("Choose a signature emoji on iPhone.")
            .foregroundStyle(HausPlatformColor.mutedInk)
        #endif
    }
}

enum CaptainProfileConfirmation: Identifiable {
    case delete
    case fullReset

    var id: Self { self }
}

extension CaptainProfileForm {
    func confirmations(_ content: some View) -> some View {
        let name = agent.displayName
        return content
            .confirmationDialog(
                confirmation == .delete ? "Delete \(name)?" : "Full Reset \(name)?",
                isPresented: Binding(get: { confirmation != nil }, set: { if !$0 { confirmation = nil } }),
                titleVisibility: .visible,
                presenting: confirmation
            ) { confirmation in
                switch confirmation {
                case .delete:
                    Button("Delete Captain", role: .destructive) {
                        apply {
                            try await actions.delete()
                            dismiss()
                        }
                    }
                case .fullReset:
                    Button("Full Reset", role: .destructive) { apply { try await actions.reset(.full) } }
                }
                Button("Cancel", role: .cancel) {}
            } message: { confirmation in
                switch confirmation {
                case .delete:
                    Text("This permanently destroys the Captain\u{2019}s local workspace, skills, session state, queues, and vault when its device can be reached. Its authored collaboration history remains.")
                case .fullReset:
                    Text("Deletes \(name)\u{2019}s memory, notes, skills and rules, then restores a starter MEMORY.md and the factory skills in a fresh session. You can restore any of them from Recently deleted in Drive for 30 days.")
                }
            }
            .confirmationDialog(
                "Change machine",
                isPresented: Binding(get: { machineTarget != nil }, set: { if !$0 { machineTarget = nil } }),
                titleVisibility: .visible,
                presenting: machineTarget
            ) { target in
                if profile.machine.isOnline {
                    Button("Change Machine") { move(to: target, fromLastSynced: false) }
                } else {
                    Button("Move Now") { move(to: target, fromLastSynced: true) }
                    Button("Wait for \(profile.machine.name)") { move(to: target, fromLastSynced: false) }
                }
                Button("Cancel", role: .cancel) {}
            } message: { target in
                Text(CaptainMachineCopy.confirmation(agent: name, from: profile.machine, to: target.name))
            }
            .captainStopConfirmation($stopTarget)
    }

    private func move(to target: CaptainMachineChoice, fromLastSynced: Bool) {
        Task { await moveMachine(to: target.id, fromLastSynced: fromLastSynced) }
    }
}
