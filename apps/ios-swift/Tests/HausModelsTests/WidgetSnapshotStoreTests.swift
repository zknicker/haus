import Foundation
import Testing
@testable import HausModels

@Suite("Widget snapshot store")
struct WidgetSnapshotStoreTests {
    @Test("A saved snapshot and its avatars read back for the widget")
    func roundTrip() async throws {
        let store = makeStore()
        let snapshot = fixture(avatar: "blippy.png")

        let wrote = try await store.save(snapshot, avatars: ["blippy.png": Data([1, 2, 3])])

        #expect(wrote)
        #expect(store.load() == snapshot)
        #expect(try Data(contentsOf: store.avatarURL("blippy.png")) == Data([1, 2, 3]))
        #expect(await store.missingAvatars(snapshot).isEmpty)
    }

    @Test("An unchanged snapshot with no new avatar writes nothing")
    func skipsUnchanged() async throws {
        let store = makeStore()
        let snapshot = fixture(avatar: "blippy.png")
        try await store.save(snapshot, avatars: ["blippy.png": Data([1])], writtenAt: Date(timeIntervalSince1970: 1))
        let firstBytes = try Data(contentsOf: store.snapshotURL)

        let wrote = try await store.save(snapshot, avatars: ["blippy.png": Data([9])], writtenAt: Date(timeIntervalSince1970: 2))

        #expect(!wrote)
        #expect(try Data(contentsOf: store.snapshotURL) == firstBytes)
        #expect(try Data(contentsOf: store.avatarURL("blippy.png")) == Data([1]))
    }

    @Test("A changed snapshot replaces the old one and drops avatars no row draws")
    func replacesAndPrunes() async throws {
        let store = makeStore()
        try await store.save(fixture(avatar: "blippy.png"), avatars: ["blippy.png": Data([1])])
        let next = fixture(avatar: "tiny.png", title: "Renamed")

        let wrote = try await store.save(next, avatars: ["tiny.png": Data([2])])

        #expect(wrote)
        #expect(store.load() == next)
        #expect(!FileManager.default.fileExists(atPath: store.avatarURL("blippy.png").path))
        #expect(FileManager.default.fileExists(atPath: store.avatarURL("tiny.png").path))
    }

    @Test("A missing avatar is reported until its bytes arrive, then saved alone")
    func missingAvatarLater() async throws {
        let store = makeStore()
        let snapshot = fixture(avatar: "blippy.png")
        try await store.save(snapshot, avatars: [:])

        #expect(await store.missingAvatars(snapshot) == ["blippy.png"])
        #expect(try await store.save(snapshot, avatars: ["blippy.png": Data([4])]))
        #expect(await store.missingAvatars(snapshot).isEmpty)
    }

    @Test("Sign-out clears the snapshot, and the widget reads signed out")
    func clearing() async throws {
        let store = makeStore()
        try await store.save(fixture(avatar: "blippy.png"), avatars: ["blippy.png": Data([1])])

        try await store.clear()

        #expect(store.load() == nil)
        #expect(!FileManager.default.fileExists(atPath: store.avatarURL("blippy.png").path))
        try await store.clear()
    }

    @Test("A file from another format version reads as no snapshot")
    func versionMismatch() async throws {
        let store = makeStore()
        try await store.save(fixture(avatar: nil), avatars: [:])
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

    private func fixture(avatar: String?, title: String = "Approve the migration plan") -> WidgetSnapshot {
        let at = Date(timeIntervalSince1970: 1_800_000_000)
        return WidgetSnapshot(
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
                    updatedAt: at,
                    lead: WidgetTaskLead(kind: .captain, id: "agent_blippy", name: "Blippy", avatarFile: avatar)
                ),
            ]
        )
    }
}
