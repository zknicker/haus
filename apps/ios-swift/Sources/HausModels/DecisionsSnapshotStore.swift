import Foundation

/// The Decisions snapshot and its faces in the App Group container the app
/// and the widget extension share. The app writes and clears; the widget only
/// reads, and never reaches the network.
public struct DecisionsSnapshotStore: Sendable {
    public static let appGroupID = "group.chat.haus.ios"

    /// The store in the shared container, or nil when this build carries no
    /// App Group entitlement.
    public static let appGroup: DecisionsSnapshotStore? = FileManager.default
        .containerURL(forSecurityApplicationGroupIdentifier: appGroupID)
        .map { DecisionsSnapshotStore(directoryURL: $0.appendingPathComponent("Decisions", isDirectory: true)) }

    public let directoryURL: URL

    public init(directoryURL: URL) {
        self.directoryURL = directoryURL
    }

    public var snapshotURL: URL {
        directoryURL.appendingPathComponent("decisions.json", isDirectory: false)
    }

    public func avatarURL(_ file: String) -> URL {
        directoryURL.appendingPathComponent(file, isDirectory: false)
    }

    /// The last snapshot written, or nil when there is none. Nil reads as
    /// signed out.
    public func load() -> DecisionsSnapshot? {
        guard let data = try? Data(contentsOf: snapshotURL) else { return nil }
        return try? HausJSON.decoder().decode(DecisionsSnapshot.self, from: data)
    }

    public func save(_ snapshot: DecisionsSnapshot, avatars: [String: Data]) throws {
        try FileManager.default.createDirectory(at: directoryURL, withIntermediateDirectories: true)
        for (file, data) in avatars {
            try data.write(to: avatarURL(file), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        }
        try HausJSON.encoder().encode(snapshot).write(
            to: snapshotURL,
            options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication]
        )
    }

    /// Sign-out, or the Server the snapshot shows is gone: deletes the
    /// snapshot and its faces. Says whether there was anything to delete.
    @discardableResult
    public func clear() throws -> Bool {
        guard FileManager.default.fileExists(atPath: directoryURL.path) else { return false }
        try FileManager.default.removeItem(at: directoryURL)
        return true
    }
}
