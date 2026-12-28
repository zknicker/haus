import HausModels
import SwiftUI

/// The screens the hub's rows push.
extension SettingsSheet {
    @ViewBuilder
    func hubDestination(for route: SettingsRoute) -> some View {
        switch route {
        case .automations:
            if canManageServer {
                AutomationsIndexView(agents: data.agents, actions: automations) { agentID in
                    path.append(.agentAutomations(id: agentID))
                }
            } else {
                SettingsUnavailableView(title: "Automations")
            }
        case .drive(let prefix):
            SettingsDriveView(
                prefix: prefix,
                load: server.loadDrive,
                onOpenFolder: { path.append(.drive(prefix: $0.path)) },
                onOpenFile: { server.openDriveFile($0) }
            )
        case .general:
            GeneralSettingsView()
        case .notifications:
            NotificationsSettingsView(setting: notifications)
        case .captains:
            CaptainsSettingsView(agents: data.agents)
        case .models:
            ModelsConnectionsView(
                connections: server.modelConnections,
                onOpenUsage: { path.append(.modelUsage) }
            )
        case .modelUsage:
            ModelConnectionsUsageView(connections: server.modelConnections ?? [])
        case .projects:
            ProjectsSettingsView(
                projects: server.projects,
                reload: server.reloadProjects,
                restore: server.restoreProject
            ) {
                path.append(.project(id: $0))
            }
        case .project(let id):
            if let project = server.projects?.first(where: { $0.id == id }) {
                ProjectSettingsDetailView(project: project)
            } else {
                SettingsUnavailableView(title: "Project")
            }
        case .server:
            ServerDetailsView(server: data.server)
        case .people:
            ServerPeopleView(members: data.members)
        case .computers:
            ServerComputersView(computers: data.computers)
        case .browser:
            BrowserSettingsView(browser: server.browser, devices: data.computers, canManage: canManageServer)
        case .appInfo:
            AppInfoView()
        case .profile, .agentRuntime, .agentAutomations, .description:
            SettingsUnavailableView(title: "Settings")
        }
    }
}
