import HausAppModel
import HausModels
import HausUI
import OSLog
import SwiftUI

/// What Home's rows do, and the Project settings route.
extension AuthenticatedHausView {
    var captainTileActions: CaptainTileActions {
        CaptainTileActions(
            open: { router.open(.captain(agentID: $0.id)) },
            openAutomations: { router.openSettings(.agentAutomations(id: $0.id)) },
            organization: store.captainOrganizationActions
        )
    }

    func openHomeRow(_ target: HomeRowTarget) {
        switch target {
        case .captain(let agentID): router.open(.captain(agentID: agentID))
        case .chat(let chatID): router.open(route(forChatID: chatID))
        case .task(let taskID): router.open(.task(taskID: taskID))
        }
    }

    /// Home's reads: Chats, unread Task chats, the active Tasks, the Projects
    /// its first steps count, and the viewer's Captain pins and folders, which
    /// no event carries.
    func refreshHome() async {
        async let inbox: Void = store.loadInbox()
        async let organization: Void = store.captainOrganization.refresh()
        async let projects: Void = store.projects.load()
        _ = await (inbox, organization, projects)
    }

    func projectSettingsDestination(_ projectID: String) -> some View {
        let projects = store.projects
        return ProjectSettingsView(
            project: projects.project(id: projectID),
            devices: (store.computers ?? []).map { ProjectSettingsDevice(id: $0.id, name: $0.name ?? "Device") },
            actions: ProjectSettingsActions(
                save: { name, key in try await projects.update(projectID: projectID, name: name, key: key) },
                setDefaultMachine: { try await projects.setDefaultMachine(projectID: projectID, computerID: $0) }
            )
        )
        .task {
            await projects.load()
            if let serverID = store.activeServer?.id, store.computers == nil {
                await store.loadComputers(serverID: serverID)
            }
        }
    }
}
