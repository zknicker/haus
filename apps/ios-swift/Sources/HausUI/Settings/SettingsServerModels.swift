import Foundation
import HausModels

/// A Project's setup as You shows it: its key and default Machine.
public struct SettingsProject: Identifiable, Hashable, Sendable {
    public let id: String
    public let name: String
    public let key: String
    public let appearance: ProjectAppearance
    public let defaultMachine: String?
    public let archivedAt: Date?

    public init(
        id: String,
        name: String,
        key: String,
        appearance: ProjectAppearance = .default,
        defaultMachine: String? = nil,
        archivedAt: Date? = nil
    ) {
        self.id = id
        self.name = name
        self.key = key
        self.appearance = appearance
        self.defaultMachine = defaultMachine
        self.archivedAt = archivedAt
    }
}

/// One model connection Captains pick models from, with its readiness and usage.
public struct SettingsModelConnection: Identifiable, Equatable, Sendable {
    public let id: String
    public let provider: ModelProvider
    public let label: String
    public let isEnabled: Bool
    public let isReady: Bool
    public let statusDetail: String?
    public let capacity: [ModelCapacityWindow]

    public init(
        id: String,
        provider: ModelProvider,
        label: String,
        isEnabled: Bool = true,
        isReady: Bool = true,
        statusDetail: String? = nil,
        capacity: [ModelCapacityWindow] = []
    ) {
        self.id = id
        self.provider = provider
        self.label = label
        self.isEnabled = isEnabled
        self.isReady = isReady
        self.statusDetail = statusDetail
        self.capacity = capacity
    }

    public init(_ connection: ModelConnection) {
        self.init(
            id: connection.id,
            provider: connection.provider,
            label: connection.label,
            isEnabled: connection.enabled,
            isReady: connection.status == .ready,
            statusDetail: connection.statusDetail,
            capacity: (connection.capacity ?? []).map(ModelCapacityWindow.init)
        )
    }

    /// "Claude · Zach's Max".
    public var title: String { "\(provider.displayName) · \(label)" }

    public var statusLabel: String {
        guard isEnabled else { return "Off" }
        return isReady ? "Ready" : "Needs attention"
    }

    /// The row's second line: what is wrong, else how much of the tightest window is left.
    public var detailLine: String? {
        if isEnabled, !isReady { return statusDetail }
        return ModelCapacityWindow.tightest(capacity).map { "\($0.percentLeft)% left" }
    }

    var usageGroup: ModelSheetGroup {
        ModelSheetGroup(id: id, provider: provider, label: label, capacity: capacity, options: [])
    }
}

/// The Server-wide reads and writes You shows beyond `SettingsData`. The App
/// owns the transport and the active Server; every closure acts on it.
public struct SettingsServerContent {
    /// `project.list`; nil until it has loaded.
    public let projects: [SettingsProject]?
    /// `modelConnections.list`; nil until it has loaded or when it is denied.
    public let modelConnections: [SettingsModelConnection]?
    public let reloadProjects: @Sendable () async throws -> Void
    /// Takes a Project out of the archive; nil when the reader may not.
    public let restoreProject: (@MainActor (_ projectID: String) async throws -> Void)?
    public let browser: SettingsBrowserContent
    /// `artifact.list` for one Drive folder, by its path prefix.
    public let loadDrive: @Sendable (String) async throws -> DriveListing
    public let openDriveFile: @MainActor (DriveFilePresentation) -> Void

    public init(
        projects: [SettingsProject]?,
        modelConnections: [SettingsModelConnection]?,
        reloadProjects: @escaping @Sendable () async throws -> Void,
        restoreProject: (@MainActor (_ projectID: String) async throws -> Void)?,
        browser: SettingsBrowserContent,
        loadDrive: @escaping @Sendable (String) async throws -> DriveListing,
        openDriveFile: @escaping @MainActor (DriveFilePresentation) -> Void
    ) {
        self.projects = projects
        self.modelConnections = modelConnections
        self.reloadProjects = reloadProjects
        self.restoreProject = restoreProject
        self.browser = browser
        self.loadDrive = loadDrive
        self.openDriveFile = openDriveFile
    }

    public static var preview: SettingsServerContent {
        SettingsServerContent(
            projects: SettingsFixtures.projects,
            modelConnections: SettingsFixtures.modelConnections,
            reloadProjects: {},
            restoreProject: { _ in },
            browser: .preview,
            loadDrive: { _ in DriveListing(folders: [], files: []) },
            openDriveFile: { _ in }
        )
    }
}

extension SettingsFixtures {
    public static let projects = [
        SettingsProject(
            id: "project-haus",
            name: "haus",
            key: "HAUS",
            appearance: ProjectAppearance(icon: "RocketIcon", color: "violet"),
            defaultMachine: "Zach's MacBook Pro"
        ),
        SettingsProject(id: "project-atlas", name: "atlas", key: "ATL", archivedAt: .now.addingTimeInterval(-604_800)),
    ]

    public static let modelConnections = [
        SettingsModelConnection(
            id: "connection-claude",
            provider: .claude,
            label: "Zach's Max",
            capacity: [ModelCapacityWindow(id: "week", label: "Week", usedPercent: 36, resetsAt: nil)]
        ),
        SettingsModelConnection(
            id: "connection-chatgpt",
            provider: .chatgpt,
            label: "Pro",
            isReady: false,
            statusDetail: "Sign in again on a Device."
        ),
    ]
}
