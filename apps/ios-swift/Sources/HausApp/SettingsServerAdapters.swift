import Foundation
import HausAppModel
import HausModels
import HausUI

/// You's Server-wide reads beyond `settingsData`: Projects, model
/// connections, and Drive folders.
extension HausStore {
    func settingsServerContent(openDriveFile: @escaping @MainActor (DriveFilePresentation) -> Void) -> SettingsServerContent {
        SettingsServerContent(
            projects: settingsProjects,
            modelConnections: modelConnections.map { read in
                read.connections.sorted { $0.position < $1.position }.map(SettingsModelConnection.init)
            },
            reloadProjects: { [projects] in try await projects.reload() },
            restoreProject: restoreProject,
            browser: settingsBrowserContent,
            loadDrive: { [weak self] prefix in
                guard let self else { throw CancellationError() }
                return try await self.driveFolder(prefix: prefix)
            },
            openDriveFile: openDriveFile
        )
    }

    private var settingsBrowserContent: SettingsBrowserContent {
        SettingsBrowserContent(
            sites: browserSites.sites,
            reloadSites: { [browserSites] in try await browserSites.reload() },
            reloadDevices: { [settingsModel] in try await settingsModel.reloadComputers() },
            add: { [browserSites] domain, deviceID in try await browserSites.add(domain, computerID: deviceID) },
            change: { [browserSites] site, deviceID in try await browserSites.change(site, computerID: deviceID) },
            loadIcon: { [browserSites] site in await browserSites.icon(for: site) }
        )
    }

    private var restoreProject: (@MainActor (String) async throws -> Void)? {
        guard canManageServer else { return nil }
        return { [projects] projectID in try await projects.restore(projectID: projectID) }
    }

    /// One `artifact.list` page for a folder, read without touching the
    /// shared Drive listing so every pushed folder keeps its own.
    func driveFolder(prefix: String) async throws -> HausUI.DriveListing {
        guard let serverID = activeServer?.id else { throw HausStoreError.serverUnavailable }
        guard let input = DriveQuery(prefix: prefix).input(serverID: serverID) else { throw DriveQueryError.tooLong }
        let page = try await client.call(DriveProcedures.list, input)
        return HausUI.DriveListing(folders: page.folders, files: page.artifacts.map { DriveFilePresentation(record: $0) })
    }

    /// The Server's Projects in its order. Blank until `project.list` has loaded.
    private var settingsProjects: [SettingsProject]? {
        projects.projects?.map { project in
            SettingsProject(
                id: project.id,
                name: project.name,
                key: project.key.rawValue,
                appearance: ProjectAppearance(project),
                defaultMachine: project.defaultMachine.map { $0.computerName ?? "Device" },
                archivedAt: project.archivedAt
            )
        }
    }
}

extension ProjectAppearance {
    init(_ project: Project) {
        self.init(icon: project.icon, color: project.color)
    }
}
