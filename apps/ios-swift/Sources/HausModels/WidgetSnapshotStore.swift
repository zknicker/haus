import Foundation

/// The widget snapshot and the avatars its rows draw, in the App Group
/// container the app and the widget extension share. The app writes; the
/// widget reads. Files, not `UserDefaults`, so neither side touches a
/// required-reason API.
public actor WidgetSnapshotStore {
    public static let appGroupID = "group.chat.haus.ios"
    static let currentVersion = 1

    private struct File: Codable {
        let version: Int
        let writtenAt: Date
        let snapshot: WidgetSnapshot
    }

    public nonisolated let directoryURL: URL

    public init(directoryURL: URL) {
        self.directoryURL = directoryURL
    }

    /// The store in the shared container, or nil when this build carries no
    /// App Group entitlement.
    public static func appGroup() -> WidgetSnapshotStore? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroupID).map {
            WidgetSnapshotStore(directoryURL: $0.appendingPathComponent("Widgets", isDirectory: true))
        }
    }

    public nonisolated var snapshotURL: URL {
        directoryURL.appendingPathComponent("my-tasks.json", isDirectory: false)
    }

    public nonisolated var avatarsURL: URL {
        directoryURL.appendingPathComponent("avatars", isDirectory: true)
    }

    public nonisolated func avatarURL(_ file: String) -> URL {
        avatarsURL.appendingPathComponent(file, isDirectory: false)
    }

    /// The last snapshot written, or nil when there is none or this build
    /// cannot read it. Nil reads as signed out. Synchronous, for the widget's
    /// timeline provider; the file is replaced atomically, so a read never
    /// sees half a write.
    public nonisolated func load() -> WidgetSnapshot? {
        guard let data = try? Data(contentsOf: snapshotURL),
              let file = try? HausJSON.decoder().decode(File.self, from: data),
              file.version == Self.currentVersion
        else { return nil }
        return file.snapshot
    }

    /// The avatar files `snapshot` draws that are not saved yet.
    public func missingAvatars(_ snapshot: WidgetSnapshot) -> Set<String> {
        snapshot.avatarFiles.filter { !FileManager.default.fileExists(atPath: avatarURL($0).path) }
    }

    /// Saves `snapshot` and the missing avatars among `avatars`, then drops
    /// the avatars no row draws. Writes nothing when the snapshot is the one
    /// on disk and no avatar is new, and says whether it wrote.
    @discardableResult
    public func save(_ snapshot: WidgetSnapshot, avatars: [String: Data], writtenAt: Date = .now) throws -> Bool {
        let missing = missingAvatars(snapshot)
        let newAvatars = avatars.filter { missing.contains($0.key) }
        guard load() != snapshot || !newAvatars.isEmpty else { return false }
        try prepareDirectories()
        for (file, data) in newAvatars {
            try data.write(to: avatarURL(file), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        }
        let file = File(version: Self.currentVersion, writtenAt: writtenAt, snapshot: snapshot)
        try HausJSON.encoder().encode(file).write(
            to: snapshotURL,
            options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication]
        )
        try pruneAvatars(keeping: snapshot.avatarFiles)
        return true
    }

    /// Sign-out, or the Server the snapshot shows is gone: the widget falls
    /// back to its signed-out state.
    public func clear() throws {
        guard FileManager.default.fileExists(atPath: directoryURL.path) else { return }
        try FileManager.default.removeItem(at: directoryURL)
    }

    private func prepareDirectories() throws {
        try FileManager.default.createDirectory(at: avatarsURL, withIntermediateDirectories: true)
        var directory = directoryURL
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try directory.setResourceValues(values)
    }

    private func pruneAvatars(keeping files: Set<String>) throws {
        let saved = try FileManager.default.contentsOfDirectory(atPath: avatarsURL.path)
        for file in saved where !files.contains(file) {
            try FileManager.default.removeItem(at: avatarURL(file))
        }
    }
}
