import Foundation
import HausAppModel
import HausModels
import HausUI
import OSLog

/// Home's Captains as the viewer arranged them (`captainOrganization`):
/// pinned tiles, loose rows, and folders, and the writes their menus make.
extension HausStore {
    var homeCaptains: HomeCaptainsPresentation {
        let tiles = Dictionary(captainTiles.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        let groups = HomeSidebar.captainGroups(
            agentIDs: agents.map(\.id),
            pins: captainOrganization.pins,
            folders: captainOrganization.folders
        )
        return HomeCaptainsPresentation(
            serverID: activeServer?.id ?? "",
            tiles: groups.pinned.compactMap { tiles[$0] },
            loose: groups.loose.compactMap { tiles[$0] },
            folders: groups.folders.map { folder in
                CaptainFolderPresentation(id: folder.id, name: folder.name, captains: folder.agentIDs.compactMap { tiles[$0] })
            }
        )
    }

    /// Each write runs at once and reports a refusal; a pin puts itself back.
    var captainOrganizationActions: CaptainOrganizationActions {
        let organization = captainOrganization
        return CaptainOrganizationActions(
            setPinned: { agentID, pinned in
                Self.write("Pinning a Captain") { try await organization.setPinned(pinned, agentID: agentID) }
            },
            move: { agentID, folderID in
                Self.write("Moving a Captain") { try await organization.moveCaptain(agentID, to: folderID) }
            },
            createFolder: { name, agentID in
                Self.write("Creating a Captain folder") { try await organization.createFolder(named: name, filing: agentID) }
            },
            renameFolder: { folderID, name in
                Self.write("Renaming a Captain folder") { try await organization.renameFolder(folderID, to: name) }
            },
            deleteFolder: { folderID in
                Self.write("Deleting a Captain folder") { try await organization.deleteFolder(folderID) }
            }
        )
    }

    /// The viewer as Home's header avatar shows them, named as Settings
    /// names them. Nil until the member directory loads.
    var homeViewer: HomeViewerPresentation? {
        guard let directory = members,
              let viewer = directory.members.first(where: { $0.userID == directory.viewerUserID })
        else { return nil }
        return HomeViewerPresentation(
            name: viewer.displayName ?? viewer.email ?? viewer.handle ?? "Haus member",
            avatarURL: resolvedAvatarURL(viewer.avatarURL)
        )
    }

    private static let organizationLogger = Logger(subsystem: "chat.haus.ios", category: "captains")

    private static func write(_ label: String, _ operation: @escaping @MainActor () async throws -> Void) {
        Task { @MainActor in
            do {
                try await operation()
            } catch {
                organizationLogger.error("\(label, privacy: .public) failed: \(error.localizedDescription, privacy: .public)")
            }
        }
    }
}
