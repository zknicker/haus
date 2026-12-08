import Foundation
import HausModels
import HausTransport
import Observation
import OSLog

/// The viewer's own arrangement of the Captains in Home: which are pinned as
/// tiles (`agent.pins`) and the folders the rest are filed in
/// (`captainFolder.*`). No event carries either, so they are read on launch
/// and on foreground. Both stay absent until their first read.
@MainActor
@Observable
public final class CaptainOrganizationModel {
    public private(set) var pins: AgentPins?
    public private(set) var folders: CaptainFolders?

    @ObservationIgnored let client: TRPCClient
    @ObservationIgnored let scope: ServerScope
    @ObservationIgnored var pinReads = ReadSequence<WholeList>()
    @ObservationIgnored var folderReads = ReadSequence<WholeList>()
    @ObservationIgnored private static let logger = Logger(subsystem: "chat.haus.ios", category: "captains")

    public init(client: TRPCClient, scope: ServerScope) {
        self.client = client
        self.scope = scope
    }

    public func reset() {
        pins = nil
        folders = nil
        pinReads.reset()
        folderReads.reset()
    }

    /// Whether a Captain is a tile. Until pins load every Captain is one, as
    /// it is for everyone who never unpinned.
    public func isPinned(_ agentID: String) -> Bool {
        pins?.isPinned(agentID) ?? true
    }

    // MARK: - Reads

    /// Both reads, each keeping its previous value when it fails.
    public func refresh() async {
        guard scope.ticket != nil else { return }
        async let pinsRead: Void = refreshPins()
        async let foldersRead: Void = refreshFolders()
        _ = await (pinsRead, foldersRead)
    }

    func refreshPins() async {
        do {
            let read = try pinReads.begin(.all, in: scope)
            let loaded = try await client.call(CaptainOrganizationProcedures.pins, ServerScopeInput(serverID: read.serverID))
            guard scope.accepts(read, in: pinReads) else { return }
            if pins != loaded { pins = loaded }
        } catch {
            Self.logger.error("Reading Captain pins failed: \(error.localizedDescription, privacy: .public)")
        }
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

    /// Pins or unpins one Captain at once, then lands the Server's answer. A
    /// refusal puts the previous pins back and throws.
    public func setPinned(_ pinned: Bool, agentID: String) async throws {
        let read = try pinReads.begin(.all, in: scope)
        let previous = pins
        pins = (pins ?? AgentPins(unpinnedAgentIDs: [])).setting(agentID, pinned: pinned)
        do {
            let input = SetAgentPinnedInput(agentID: agentID, pinned: pinned, serverID: read.serverID)
            let landed = try await client.call(CaptainOrganizationProcedures.setPinned, input)
            if scope.accepts(read, in: pinReads), pins != landed { pins = landed }
        } catch {
            if scope.accepts(read, in: pinReads) { pins = previous }
            throw error
        }
    }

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
