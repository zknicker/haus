import Foundation
import Synchronization

/// The Decisions snapshot and its faces in the App Group container the app
/// and the widget extension share. The app writes and clears; the widget only
/// reads, and never reaches the network.
///
/// Every write carries the number `startWrite()` gave it before it read the
/// app's state. A save lands only when no later write has saved and no clear
/// came after its start, so a slow write never replaces a newer snapshot or
/// brings back a signed-out account's Decisions.
public actor DecisionsSnapshotStore {
    public static let appGroupID = "group.chat.haus.ios"

    /// The store in the shared container, or nil when this build carries no
    /// App Group entitlement. One instance per process, so every writer and
    /// every clear share one write order.
    public static let appGroup: DecisionsSnapshotStore? = FileManager.default
        .containerURL(forSecurityApplicationGroupIdentifier: appGroupID)
        .map { DecisionsSnapshotStore(directoryURL: $0.appendingPathComponent("Decisions", isDirectory: true)) }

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

    public nonisolated var snapshotURL: URL {
        directoryURL.appendingPathComponent("decisions.json", isDirectory: false)
    }

    public nonisolated var facesURL: URL {
        directoryURL.appendingPathComponent("faces", isDirectory: true)
    }

    public nonisolated func avatarURL(_ file: String) -> URL {
        facesURL.appendingPathComponent(file, isDirectory: false)
    }

    /// Numbers a write that is about to read the app's state. Call it before
    /// the read, on the same actor, so a later number always means newer state.
    public nonisolated func startWrite() -> Int {
        writeOrder.withLock { order in
            order.started += 1
            return order.started
        }
    }

    /// The last snapshot written, or nil when there is none. Nil reads as
    /// signed out. Synchronous, for the widget's timeline; the file is
    /// replaced atomically, so a read never sees half a write.
    public nonisolated func load() -> DecisionsSnapshot? {
        guard let data = try? Data(contentsOf: snapshotURL) else { return nil }
        return try? HausJSON.decoder().decode(DecisionsSnapshot.self, from: data)
    }

    /// The face files `snapshot` draws that are not saved yet.
    public func missingAvatars(_ snapshot: DecisionsSnapshot) -> Set<String> {
        snapshot.avatarFiles.filter { !FileManager.default.fileExists(atPath: avatarURL($0).path) }
    }

    /// Saves `snapshot`, which write `write` read, with the missing faces
    /// among `avatars`, then drops the faces no row draws. Writes nothing when
    /// a later write has saved, a clear came after this write started, or the
    /// snapshot is the one on disk and no face is new. Says whether it wrote.
    @discardableResult
    public func save(_ snapshot: DecisionsSnapshot, avatars: [String: Data], write: Int) throws -> Bool {
        let isCurrent = writeOrder.withLock { order in
            guard write > order.saved, write > order.cleared else { return false }
            order.saved = write
            return true
        }
        guard isCurrent else { return false }
        let missing = missingAvatars(snapshot)
        let newAvatars = avatars.filter { missing.contains($0.key) }
        guard load() != snapshot || !newAvatars.isEmpty else { return false }
        try FileManager.default.createDirectory(at: facesURL, withIntermediateDirectories: true)
        for (file, data) in newAvatars {
            try data.write(to: avatarURL(file), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        }
        try HausJSON.encoder().encode(snapshot).write(
            to: snapshotURL,
            options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication]
        )
        let saved = try FileManager.default.contentsOfDirectory(atPath: facesURL.path)
        for file in saved where !snapshot.avatarFiles.contains(file) {
            try FileManager.default.removeItem(at: avatarURL(file))
        }
        return true
    }

    /// Sign-out, or the Server the snapshot shows is gone: deletes the
    /// snapshot and its faces, and no write started before this saves. Says
    /// whether there was anything to delete.
    @discardableResult
    public func clear() throws -> Bool {
        writeOrder.withLock { $0.cleared = $0.started }
        guard FileManager.default.fileExists(atPath: directoryURL.path) else { return false }
        try FileManager.default.removeItem(at: directoryURL)
        return true
    }
}
