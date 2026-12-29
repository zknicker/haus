import HausAppModel
import HausModels
import HausUI
import OSLog
import SwiftUI

/// Each tab's root screen, re-homed from the drawer, the Inbox, and the
/// Settings sheet as they were.
extension AuthenticatedHausView {
    /// Home reads afresh for each Server, so a launch that settles on a
    /// different Server than the cached one still lands its Tasks.
    var homeRoot: some View {
        HomeTabView(
            firstRun: firstRun,
            captains: store.homeCaptains,
            sidebar: store.homeSidebar,
            viewer: store.homeViewer,
            selected: selectedHomeTarget,
            tileActions: captainTileActions,
            onOpen: openHomeRow,
            onMarkRead: { chatID in Task { await store.markInboxRowRead(id: chatID) } },
            onRefresh: refreshHome,
            onNewCaptain: store.canManageServer ? { router.present(.newCaptain) } : nil,
            onNewChannel: { router.present(.newChannel) },
            onNewProject: { router.present(.newProject) },
            onOpenArchivedChannels: { router.present(.archivedChannels) },
            onCompose: { router.composeTask() },
            onOpenSettings: { router.openSettings() }
        )
        .task(id: store.scope.serverID) { await refreshHome() }
        .toolbar {
            if router.layout == .stack { askAnythingCompose }
        }
    }

    var tasksRoot: some View {
        TasksTabScreen(
            store: store,
            view: $router.tasksView,
            captainID: $router.tasksCaptainID,
            selectedTaskID: selectedTaskID,
            viewer: viewerAvatar,
            onOpenTask: { router.open(.task(taskID: $0, messageID: nil)) },
            onNewTask: { router.composeTask() }
        )
    }

    /// Every tab root but Search ends its header with the viewer's avatar, which opens Settings.
    var viewerAvatar: ViewerToolbarItem {
        ViewerToolbarItem(viewer: store.homeViewer) { router.openSettings() }
    }

    /// Drive's root: the Files browser at the top folder, titled as a tab and
    /// refreshed by a pull. Its folders and files push onto the Drive stack.
    var driveRoot: some View {
        let listing = store.drive.listing.flatMap { $0.query.prefix.isEmpty ? $0.page : nil }
        return DriveBrowserView(
            title: "Drive",
            listing: listing.map {
                HausUI.DriveListing(folders: $0.folders, files: $0.artifacts.map(store.driveFilePresentation))
            },
            onOpenFolder: { router.open(.driveFile(path: DrivePath.folder($0.path))) },
            onOpenFile: { router.open(.driveFile(path: $0.metadata.path)) },
            onRefresh: loadDriveRoot
        )
        .task(id: store.scope.serverID) { await loadDriveRoot() }
        .toolbar { viewerAvatar }
    }

    private func loadDriveRoot() async {
        do {
            try await store.drive.show(DriveQuery(prefix: ""))
        } catch {
            Logger(subsystem: "chat.haus.ios", category: "drive")
                .error("Reading Drive failed: \(error.localizedDescription, privacy: .public)")
        }
    }

    /// Activity's root: who is working now, then every Captain's settled turns.
    var activityRoot: some View {
        ActivityTabScreen(store: store, onOpen: openHomeRow)
            .toolbar { viewerAvatar }
    }

    /// Settings as a sheet on their own stack: the hub, then the screens it
    /// pushes. Drive opens in the Drive tab.
    @ViewBuilder
    var settingsSheet: some View {
        if let data = store.settingsData {
            NavigationStack(path: $router.settingsPath) {
                SettingsSheet(
                    tabPath: $router.settingsPath,
                    data: data,
                    persistence: store.settingsPersistence,
                    automations: store.agentAutomations { router.open(route(forChatID: $0), from: .outside) },
                    stoppedClaims: store.agentStoppedClaims { openClaim($0) },
                    notifications: push.setting,
                    server: store.settingsServerContent { file in
                        router.selectedTab = .drive
                        router.open(.driveFile(path: file.metadata.path))
                    },
                    appearance: appearanceBinding,
                    serverSwitcher: ServerSwitcher(
                        servers: store.servers.map { ServerSwitcher.Server(id: $0.id, name: $0.displayName) },
                        activeServerID: store.activeServer?.id,
                        onSwitch: { serverID in Task { await switchServer(serverID) } }
                    ),
                    onSignOut: { try await store.signOut() }
                )
            }
        }
    }

    /// Stacked, a hit opens in its own tab. Split, it replaces the
    /// selection beside Search's list and opens scrolled to the match.
    var searchRoot: some View {
        let origin: RouteOrigin = router.layout == .split ? .inside : .outside
        return SearchTabView(
            chats: store.chatDestinations.compactMap(\.durableChat),
            searchMessages: { query, chatID in try await store.searchMessagePresentations(query: query, chatID: chatID) },
            searchRecoveryRevision: store.messageSearchRevision,
            isTabRoot: true,
            palette: store.searchPaletteContent,
            actions: SearchPaletteActions(
                onSelectCaptain: { router.open(.captain(agentID: $0), from: origin) },
                onSelectProject: { router.open(.projectSettings(projectID: $0), from: .outside) },
                onSelectTask: { router.open(.task(taskID: $0), from: origin) },
                onOpenPeople: { router.open(.settings(.people), from: .outside) },
                onNewTask: { router.composeTask() },
                onNewChannel: { router.present(.newChannel) },
                onNewProject: { router.present(.newProject) },
                onGoToTasks: { router.selectedTab = .tasks },
                onGoToSettings: { router.openSettings() },
                onClose: { router.closeSearch() },
                onAppear: { await store.loadSearchPalette() }
            ),
            selection: searchSelection,
            onSelectChat: { router.open(route(forChatID: $0.id), from: origin) },
            onSelectMessage: { router.open(route(forChatID: $0.chatID, messageID: $0.id), from: origin) }
        )
    }

    /// The conversation selected beside a split tab's list.
    private func selectedConversation(_ tab: HausTab) -> HausConversation? {
        guard case let .split(selection?, _, _) = router.panes(tab) else { return nil }
        return selection.conversation
    }

    private var selectedTaskID: String? {
        if case .task(let taskID)? = selectedConversation(.tasks) { taskID } else { nil }
    }

    private var searchSelection: SearchSelection? {
        guard case let .split(selection?, _, _) = router.panes(.search) else { return nil }
        if let reveal = selection.revealedMessage { return .message(reveal.messageID) }
        switch selection.conversation {
        case .chat(let chatID)?: return .chat(chatID)
        case .captain(let agentID)?: return .captain(agentID)
        case .task(let taskID)?: return .task(taskID)
        case nil: return nil
        }
    }

    /// A fresh Server's next steps. Blank until the Chat list, the Projects
    /// and, for someone who can add Captains, the Devices have loaded.
    var firstRun: FirstRunPresentation? {
        guard store.hasLoadedChats, let projects = store.projects.activeProjects,
              !store.canManageServer || store.computers != nil
        else { return nil }
        guard let copy = FirstRunCopy.needed(
            projectCount: projects.count,
            captainCount: store.agents.count,
            deviceCount: store.computers?.count,
            canManage: store.canManageServer
        ) else { return nil }
        return FirstRunPresentation(
            title: copy.title,
            description: copy.description,
            steps: copy.actions.map { action in
                switch action {
                case .connectDevice:
                    .init(title: "Connect a Device") { router.open(.settings(.computers), from: .outside) }
                case .newProject:
                    .init(title: "New project") { router.present(.newProject) }
                case .newCaptain:
                    .init(title: "New Captain") { router.present(.newCaptain) }
                }
            }
        )
    }
}
