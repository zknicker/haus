import Foundation
import HausModels
import HausTransport
import Observation
import OSLog

/// The viewer's own Captain folders in Home (`captainFolder.*`). No event
/// carries them, so they are read on launch and on foreground. They stay
/// absent until their first read.
@MainActor
@Observable
public final class CaptainOrganizationModel {
    public private(set) var folders: CaptainFolders?

    @ObservationIgnored let client: TRPCClient
    @ObservationIgnored let scope: ServerScope
    @ObservationIgnored var folderReads = ReadSequence<WholeList>()
    @ObservationIgnored private static let logger = Logger(subsystem: "chat.haus.ios", category: "captains")

    public init(client: TRPCClient, scope: ServerScope) {
        self.client = client
        self.scope = scope
    }

    public func reset() {
        folders = nil
        folderReads.reset()
    }

    // MARK: - Reads

    /// Reads the folders, keeping the previous value when the read fails.
    public func refresh() async {
        guard scope.ticket != nil else { return }
        await refreshFolders()
    }

    func refreshFolders() async {
        do {
            let read = try folderReads.begin(.all, in: scope)
            let loaded = try await client.call(CaptainOrganizationProcedures.folders, ServerScopeInput(serverID: read.serverID))
            landFolders(loaded, for: read)
        } catch {
            Self.logger.error("Reading Captain folders failed: \(error.localizedDescription, privacy: .public)")
        }
    }

    // MARK: - Writes

    /// A new last folder, optionally filing `agentID` in it.
    public func createFolder(named name: String, filing agentID: String? = nil) async throws {
        try await writeFolders { serverID in
            try await self.client.call(
                CaptainOrganizationProcedures.createFolder,
                CreateCaptainFolderInput(agentID: agentID, name: name, serverID: serverID)
            )
        }
    }

    public func renameFolder(_ folderID: String, to name: String) async throws {
        try await writeFolders { serverID in
            try await self.client.call(
                CaptainOrganizationProcedures.renameFolder,
                RenameCaptainFolderInput(folderID: folderID, name: name, serverID: serverID)
            )
        }
    }

    /// Deletes a folder; its Captains go back to being unfiled.
    public func deleteFolder(_ folderID: String) async throws {
        try await writeFolders { serverID in
            try await self.client.call(
                CaptainOrganizationProcedures.deleteFolder,
                DeleteCaptainFolderInput(folderID: folderID, serverID: serverID)
            )
        }
    }

    /// Files a Captain in a folder, or takes it out with nil.
    public func moveCaptain(_ agentID: String, to folderID: String?) async throws {
        try await writeFolders { serverID in
            try await self.client.call(
                CaptainOrganizationProcedures.moveCaptain,
                MoveCaptainInput(agentID: agentID, folderID: folderID, serverID: serverID)
            )
        }
    }

    private func writeFolders(_ write: (String) async throws -> CaptainFolders) async throws {
        let read = try folderReads.begin(.all, in: scope)
        landFolders(try await write(read.serverID), for: read)
    }

    private func landFolders(_ loaded: CaptainFolders, for read: ScopedRead<WholeList>) {
        guard scope.accepts(read, in: folderReads), folders != loaded else { return }
        folders = loaded
    }
}
