import Foundation

/// Home's Captains, as the desktop sidebar groups them: the pinned ones as
/// tiles, then the unpinned ones as loose rows, then each of the viewer's
/// folders over its rows.
public struct HomeCaptainsPresentation: Hashable, Sendable {
    /// The Server the folds are kept for on this device.
    public let serverID: String
    public let tiles: [CaptainTilePresentation]
    public let loose: [CaptainTilePresentation]
    public let folders: [CaptainFolderPresentation]

    public init(
        serverID: String,
        tiles: [CaptainTilePresentation],
        loose: [CaptainTilePresentation],
        folders: [CaptainFolderPresentation]
    ) {
        self.serverID = serverID
        self.tiles = tiles
        self.loose = loose
        self.folders = folders
    }

    var allCaptains: [CaptainTilePresentation] {
        tiles + loose + folders.flatMap(\.captains)
    }

    func folderID(of agentID: String) -> String? {
        folders.first { folder in folder.captains.contains { $0.id == agentID } }?.id
    }
}

/// One of the viewer's Captain folders and the unpinned Captains filed in it.
public struct CaptainFolderPresentation: Identifiable, Hashable, Sendable {
    public let id: String
    public let name: String
    public let captains: [CaptainTilePresentation]

    public init(id: String, name: String, captains: [CaptainTilePresentation]) {
        self.id = id
        self.name = name
        self.captains = captains
    }
}

/// The viewer's own arrangement of the Captains: pins and folders. Each
/// write lands optimistically or with the Server's answer; the App reports
/// a refusal.
public struct CaptainOrganizationActions {
    let setPinned: (String, Bool) -> Void
    let move: (String, String?) -> Void
    let createFolder: (String, String?) -> Void
    let renameFolder: (String, String) -> Void
    let deleteFolder: (String) -> Void

    /// - Parameters:
    ///   - setPinned: pins or unpins one Captain by id.
    ///   - move: files a Captain in a folder, or takes it out with nil.
    ///   - createFolder: a new last folder by name, optionally filing a Captain in it.
    ///   - renameFolder: a folder id and its new name.
    ///   - deleteFolder: its Captains go back to loose rows.
    public init(
        setPinned: @escaping (String, Bool) -> Void,
        move: @escaping (String, String?) -> Void,
        createFolder: @escaping (String, String?) -> Void,
        renameFolder: @escaping (String, String) -> Void,
        deleteFolder: @escaping (String) -> Void
    ) {
        self.setPinned = setPinned
        self.move = move
        self.createFolder = createFolder
        self.renameFolder = renameFolder
        self.deleteFolder = deleteFolder
    }
}

/// The name a folder alert asks for: a new folder, optionally filing a
/// Captain in it, or a new name for one.
enum CaptainFolderPrompt: Identifiable, Hashable {
    case create(agentID: String?)
    case rename(folderID: String, name: String)

    var id: String {
        switch self {
        case .create(let agentID): "create:\(agentID ?? "")"
        case .rename(let folderID, _): "rename:\(folderID)"
        }
    }

    var title: String {
        switch self {
        case .create: "New folder"
        case .rename: "Rename folder"
        }
    }

    var confirmTitle: String {
        switch self {
        case .create: "Create"
        case .rename: "Rename"
        }
    }

    var initialName: String {
        switch self {
        case .create: ""
        case .rename(_, let name): name
        }
    }
}

/// The viewer as Home's header shows them; their avatar opens Settings.
public struct HomeViewerPresentation: Hashable, Sendable {
    public let name: String
    public let avatarURL: URL?

    public init(name: String, avatarURL: URL?) {
        self.name = name
        self.avatarURL = avatarURL
    }
}
