import HausModels
import SwiftUI

extension SettingsSheet {
    @ViewBuilder
    func destination(for route: SettingsRoute) -> some View {
        switch route {
        case .profile:
            HumanProfileView(
                person: data.viewer,
                onEditDescription: { ownerID, title in
                    path.append(.description(ownerID: ownerID, title: title))
                },
                onSave: { updated in
                    let saved = try await persistence.saveHumanProfile(
                        updated.id,
                        updated.displayName,
                        updated.handle,
                        updated.description
                    )
                    updateViewer(saved)
                    return saved
                },
                onSaveAvatar: { payload in
                    let saved = try await persistence.saveHumanAvatar(data.viewer.id, payload)
                    await MainActor.run {
                        updateViewer(saved)
                    }
                },
                onSaveTimezone: { timezone in
                    let saved = try await persistence.saveHumanTimezone(data.viewer.id, timezone)
                    updateViewer(saved)
                    return saved
                }
            )
        case .agentRuntime(let id):
            if let agent = data.agents.first(where: { $0.id == id }),
               let configuration = agent.runtimeConfiguration,
               configuration.canEdit {
                AgentRuntimeConfigurationView(
                    configuration: configuration,
                    onSave: { draft in
                        let saved = try await persistence.saveAgentRuntime(agent.id, draft)
                        updateAgent(saved)
                    }
                )
            } else {
                SettingsUnavailableView(title: "Runtime configuration")
            }
        case .agentAutomations(let id):
            if let agent = data.agents.first(where: { $0.id == id }), canManageServer {
                AgentAutomationsView(
                    agentID: agent.id,
                    agentName: agent.displayName,
                    actions: automations,
                    viewerZone: HumanTimezone.viewerZone(saved: data.viewer.timezone),
                    onOpenChat: { chatID in
                        automations.openChat(chatID)
                    }
                )
            } else {
                SettingsUnavailableView(title: "Automations")
            }
        case .automations, .drive, .general, .notifications, .captains, .models, .modelUsage, .projects, .project,
             .server, .people, .computers, .browser, .appInfo:
            hubDestination(for: route)
        case .description(let ownerID, let title):
            DescriptionEditorView(
                title: title,
                value: currentDescription(ownerID: ownerID),
                onSave: { updatedValue in
                    try await saveDescription(ownerID: ownerID, value: updatedValue)
                    path.removeLast()
                }
            )
        }
    }

    var canManageServer: Bool { data.canManageServer }
}
