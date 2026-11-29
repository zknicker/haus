import Foundation
import Synchronization

/// The widget snapshot and the avatars its rows draw, in the App Group
/// container the app and the widget extension share. The app writes; the
/// widget reads. Files, not `UserDefaults`, so neither side touches a
/// required-reason API.
///
/// Every write carries the number `startWrite()` gave it when it read the
/// app's state. A save lands only when no later write has saved and no clear
/// came after its start, so a slow write cannot bring back a signed-out
/// account's Tasks or replace newer ones.
public actor WidgetSnapshotStore {
    public static let appGroupID = "group.chat.haus.ios"
    static let currentVersion = 1

    /// The store in the shared container, or nil when this build carries no
    /// App Group entitlement. One instance per process, so every writer and
    /// every clear share one write order.
    public static let appGroup: WidgetSnapshotStore? = FileManager.default
        .containerURL(forSecurityApplicationGroupIdentifier: appGroupID)
        .map { WidgetSnapshotStore(directoryURL: $0.appendingPathComponent("Widgets", isDirectory: true)) }

    private struct File: Codable {
        let version: Int
        let writtenAt: Date
        let snapshot: WidgetSnapshot
    }

    private struct WriteOrder {
        var started = 0
        var saved = 0
        var cleared = 0
    }

    public nonisolated let directoryURL: URL
    private nonisolated let writeOrder = Mutex(WriteOrder())

    public init(directoryURL: URL) {
        self.directoryURL = directoryURL
    }

    /// Numbers a write that is about to read the app's state. Call it before
    /// the read, on the same actor, so a later number always means newer state.
    public nonisolated func startWrite() -> Int {
        writeOrder.withLock { order in
            order.started += 1
            return order.started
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

    /// Saves `snapshot`, which write `write` read, with the missing avatars
    /// among `avatars`, then drops the avatars no row draws. Writes nothing
    /// when a later write has saved, a clear came after this write started,
    /// or the snapshot is the one on disk and no avatar is new. Says whether
    /// it wrote.
    @discardableResult
    public func save(
        _ snapshot: WidgetSnapshot,
        avatars: [String: Data],
        write: Int,
        writtenAt: Date = .now
    ) throws -> Bool {
        let isCurrent = writeOrder.withLock { order in
            guard write > order.saved, write > order.cleared else { return false }
            order.saved = write
            return true
        }
        guard isCurrent else { return false }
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
    /// back to its signed-out state, and no write started before this saves.
    /// Says whether there was anything to delete.
    @discardableResult
    public func clear() throws -> Bool {
        writeOrder.withLock { $0.cleared = $0.started }
        guard FileManager.default.fileExists(atPath: directoryURL.path) else { return false }
        try FileManager.default.removeItem(at: directoryURL)
        return true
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
