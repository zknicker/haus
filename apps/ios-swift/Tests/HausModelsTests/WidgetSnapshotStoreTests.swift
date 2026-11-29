import Foundation
import Testing
@testable import HausModels

@Suite("Widget snapshot store")
struct WidgetSnapshotStoreTests {
    @Test("A saved snapshot and its avatars read back for the widget")
    func roundTrip() async throws {
        let store = makeStore()
        let snapshot = fixture(avatar: "blippy.png")

        let wrote = try await store.save(snapshot, avatars: ["blippy.png": Data([1, 2, 3])], write: store.startWrite())

        #expect(wrote)
        #expect(store.load() == snapshot)
        #expect(try Data(contentsOf: store.avatarURL("blippy.png")) == Data([1, 2, 3]))
        #expect(await store.missingAvatars(snapshot).isEmpty)
    }

    @Test("An unchanged snapshot with no new avatar writes nothing")
    func skipsUnchanged() async throws {
        let store = makeStore()
        let snapshot = fixture(avatar: "blippy.png")
        try await store.save(
            snapshot,
            avatars: ["blippy.png": Data([1])],
            write: store.startWrite(),
            writtenAt: Date(timeIntervalSince1970: 1)
        )
        let firstBytes = try Data(contentsOf: store.snapshotURL)

        let wrote = try await store.save(
            snapshot,
            avatars: ["blippy.png": Data([9])],
            write: store.startWrite(),
            writtenAt: Date(timeIntervalSince1970: 2)
        )

        #expect(!wrote)
        #expect(try Data(contentsOf: store.snapshotURL) == firstBytes)
        #expect(try Data(contentsOf: store.avatarURL("blippy.png")) == Data([1]))
    }

    @Test("A Server timestamp with milliseconds reads back equal, so an unchanged snapshot writes nothing")
    func serverTimestampsCompareEqual() async throws {
        let store = makeStore()
        let createdAt = try #require(HausISO8601.date(from: "2026-11-29T10:15:42.123Z"))
        let snapshot = fixture(avatar: nil, createdAt: createdAt)
        try await store.save(snapshot, avatars: [:], write: store.startWrite(), writtenAt: Date(timeIntervalSince1970: 1))

        #expect(store.load() == snapshot)
        #expect(try await !store.save(
            snapshot,
            avatars: [:],
            write: store.startWrite(),
            writtenAt: Date(timeIntervalSince1970: 2)
        ))
    }

    @Test("A changed snapshot replaces the old one and drops avatars no row draws")
    func replacesAndPrunes() async throws {
        let store = makeStore()
        try await store.save(fixture(avatar: "blippy.png"), avatars: ["blippy.png": Data([1])], write: store.startWrite())
        let next = fixture(avatar: "tiny.png", title: "Renamed")

        let wrote = try await store.save(next, avatars: ["tiny.png": Data([2])], write: store.startWrite())

        #expect(wrote)
        #expect(store.load() == next)
        #expect(!FileManager.default.fileExists(atPath: store.avatarURL("blippy.png").path))
        #expect(FileManager.default.fileExists(atPath: store.avatarURL("tiny.png").path))
    }

    @Test("A missing avatar is reported until its bytes arrive, then saved alone")
    func missingAvatarLater() async throws {
        let store = makeStore()
        let snapshot = fixture(avatar: "blippy.png")
        try await store.save(snapshot, avatars: [:], write: store.startWrite())

        #expect(await store.missingAvatars(snapshot) == ["blippy.png"])
        #expect(try await store.save(snapshot, avatars: ["blippy.png": Data([4])], write: store.startWrite()))
        #expect(await store.missingAvatars(snapshot).isEmpty)
    }

    @Test("Sign-out clears the snapshot, and the widget reads signed out")
    func clearing() async throws {
        let store = makeStore()
        try await store.save(fixture(avatar: "blippy.png"), avatars: ["blippy.png": Data([1])], write: store.startWrite())

        #expect(try await store.clear())

        #expect(store.load() == nil)
        #expect(!FileManager.default.fileExists(atPath: store.avatarURL("blippy.png").path))
        #expect(try await !store.clear())
    }

    @Test("A write started before a clear does not save after it")
    func clearSupersedesStartedWrites() async throws {
        let store = makeStore()
        let started = store.startWrite()

        try await store.clear()
        let wrote = try await store.save(fixture(avatar: "blippy.png"), avatars: ["blippy.png": Data([1])], write: started)

        #expect(!wrote)
        #expect(store.load() == nil)
        #expect(try await store.save(fixture(avatar: nil), avatars: [:], write: store.startWrite()))
    }

    @Test("An older write does not overwrite a newer one")
    func newerWriteWins() async throws {
        let store = makeStore()
        let older = store.startWrite()
        let newer = store.startWrite()
        let latest = fixture(avatar: nil, title: "Newer")

        try await store.save(latest, avatars: [:], write: newer)
        let wrote = try await store.save(fixture(avatar: nil, title: "Older"), avatars: [:], write: older)

        #expect(!wrote)
        #expect(store.load() == latest)
    }

    @Test("A file from another format version reads as no snapshot")
    func versionMismatch() async throws {
        let store = makeStore()
        try await store.save(fixture(avatar: nil), avatars: [:], write: store.startWrite())
        var object = try #require(
            JSONSerialization.jsonObject(with: Data(contentsOf: store.snapshotURL)) as? [String: Any]
        )
        object["version"] = WidgetSnapshotStore.currentVersion + 1
        try JSONSerialization.data(withJSONObject: object).write(to: store.snapshotURL)

        #expect(store.load() == nil)
    }

    private func makeStore() -> WidgetSnapshotStore {
        WidgetSnapshotStore(
            directoryURL: FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        )
    }

    private func fixture(
        avatar: String?,
        title: String = "Approve the migration plan",
        createdAt at: Date = Date(timeIntervalSince1970: 1_800_000_000)
    ) -> WidgetSnapshot {
        WidgetSnapshot(
            serverID: "srv_a",
            activeCount: 1,
            workingCount: 0,
            rows: [
                WidgetTaskRow(
                    id: "task_1",
                    shortID: "abcd1234",
                    title: title,
                    activity: .working,
                    needsYou: true,
                    createdAt: at,
                    lead: WidgetTaskLead(kind: .captain, id: "agent_blippy", name: "Blippy", avatarFile: avatar)
                ),
            ]
        )
    }
}
