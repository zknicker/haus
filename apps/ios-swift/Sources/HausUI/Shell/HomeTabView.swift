import HausModels
import SwiftUI

/// The Home tab's root: the desktop sidebar's sections at every width
/// (`HomeSidebarSections`), under a fresh Server's next steps. The header's viewer avatar opens Settings, as the desktop
/// rail's avatar menu does.
public struct HomeTabView: View {
    private let firstRun: FirstRunPresentation?
    private let captains: HomeCaptainsPresentation
    private let sidebar: HomeSidebarPresentation?
    private let viewer: HomeViewerPresentation?
    /// The row the content pane beside the list shows.
    private let selected: HomeRowTarget?
    private let tileActions: CaptainTileActions
    private let sectionActions: HomeSectionActions
    private let createActions: HomeCreateActions
    private let onRefresh: () async -> Void
    private let onCompose: (() -> Void)?
    private let onOpenSettings: () -> Void

    @Environment(\.isListColumn) private var isListColumn
    @Environment(\.shellChrome) private var shellChrome
    @State private var collapsed: Set<HomeSection> = []
    @State private var folderPrompt: CaptainFolderPrompt?
    @State private var folderName = ""

    /// - Parameter onCompose: the list column header's compose button.
    public init(
        firstRun: FirstRunPresentation?,
        captains: HomeCaptainsPresentation,
        sidebar: HomeSidebarPresentation?,
        viewer: HomeViewerPresentation?,
        selected: HomeRowTarget? = nil,
        tileActions: CaptainTileActions,
        onOpen: @escaping (HomeRowTarget) -> Void,
        onMarkRead: @escaping (String) -> Void,
        onRefresh: @escaping () async -> Void,
        onNewCaptain: (() -> Void)?,
        onNewChannel: @escaping () -> Void,
        onNewProject: @escaping () -> Void,
        onOpenArchivedChannels: @escaping () -> Void,
        onCompose: (() -> Void)?,
        onOpenSettings: @escaping () -> Void
    ) {
        self.firstRun = firstRun
        self.captains = captains
        self.sidebar = sidebar
        self.viewer = viewer
        self.selected = selected
        self.tileActions = tileActions
        sectionActions = HomeSectionActions(open: onOpen, markRead: onMarkRead)
        createActions = HomeCreateActions(
            newCaptain: onNewCaptain,
            newChannel: onNewChannel,
            newProject: onNewProject,
            openArchivedChannels: onOpenArchivedChannels
        )
        self.onRefresh = onRefresh
        self.onCompose = onCompose
        self.onOpenSettings = onOpenSettings
    }

    public var body: some View {
        TimelineView(.periodic(from: .now, by: 60)) { context in
            list(now: context.date)
        }
        .scrollContentBackground(.hidden)
        .background(HausPlatformColor.canvas)
        .refreshable { await onRefresh() }
        .homeHeader(leadsColumn: leadsColumn, tempo: ghostTempo)
        .toolbar {
            if leadsColumn, let onCompose {
                ColumnHeaderButton("New Task", systemImage: "square.and.pencil", action: onCompose)
            }
            HomeNewMenu(actions: createActions)
            ViewerToolbarItem(viewer: viewer, action: onOpenSettings)
        }
        .captainFolderAlert($folderPrompt, name: $folderName, organization: tileActions.organization)
    }

    /// Beside the content pane under stock bars the header leads with the
    /// ghost, as the desktop sidebar does.
    private var leadsColumn: Bool {
        isListColumn && shellChrome == .stock
    }

    private var ghostTempo: HausGhostTempo {
        let all = captains.allCaptains
        return .resolve(isSnapshotReady: !all.isEmpty, hasWorkingAgent: all.contains(where: \.isWorking))
    }

    private var captainMenu: CaptainMenuContext {
        CaptainMenuContext(actions: tileActions, captains: captains) { prompt in
            folderName = prompt.initialName
            folderPrompt = prompt
        }
    }

    private func list(now: Date) -> some View {
        List {
            if let firstRun {
                FirstRunPanel(firstRun: firstRun).hausPlainRow()
            }
            HomeSidebarSections(
                captainMenu: captainMenu,
                sidebar: sidebar,
                selected: selected,
                collapsed: $collapsed,
                now: now,
                actions: sectionActions
            )
        }
        .listStyle(.plain)
        .environment(\.defaultMinListRowHeight, 0)
        .animation(.default, value: captains)
        .animation(.default, value: sidebar)
    }
}

extension View {
    /// The folder name alert: New folder (optionally filing a Captain in it)
    /// or Rename folder, confirmed once the name holds more than spaces.
    func captainFolderAlert(
        _ prompt: Binding<CaptainFolderPrompt?>,
        name: Binding<String>,
        organization: CaptainOrganizationActions
    ) -> some View {
        let trimmed = name.wrappedValue.trimmingCharacters(in: .whitespacesAndNewlines)
        return alert(
            prompt.wrappedValue?.title ?? "",
            isPresented: Binding(get: { prompt.wrappedValue != nil }, set: { if !$0 { prompt.wrappedValue = nil } }),
            presenting: prompt.wrappedValue
        ) { asked in
            TextField("Name", text: name)
            Button("Cancel", role: .cancel) {}
            Button(asked.confirmTitle) {
                switch asked {
                case .create(let agentID): organization.createFolder(trimmed, agentID)
                case .rename(let folderID, _): organization.renameFolder(folderID, trimmed)
                }
            }
            .disabled(trimmed.isEmpty)
        }
    }
}
