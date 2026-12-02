import Foundation
import Testing
@testable import HausModels

@Suite("Decisions snapshot store")
struct DecisionsSnapshotStoreTests {
    @Test("A saved snapshot and its faces read back for the widget")
    func roundTrip() async throws {
        let store = makeStore()
        let snapshot = fixture(["dcs_1"])

        #expect(try await store.save(snapshot, avatars: ["blippy.png": Data([1, 2, 3])], write: store.startWrite()))

        #expect(store.load() == snapshot)
        #expect(try Data(contentsOf: store.avatarURL("blippy.png")) == Data([1, 2, 3]))
    }

    @Test("An unchanged snapshot with no new face writes nothing")
    func unchangedSkips() async throws {
        let store = makeStore()
        try await store.save(fixture(["dcs_1"]), avatars: ["blippy.png": Data([1])], write: store.startWrite())

        #expect(try await !store.save(fixture(["dcs_1"]), avatars: ["blippy.png": Data([1])], write: store.startWrite()))
    }

    @Test("A slow write never replaces a newer snapshot")
    func olderWriteLosesToNewer() async throws {
        let store = makeStore()
        let slow = store.startWrite()
        let fast = store.startWrite()

        #expect(try await store.save(fixture(["dcs_2"]), avatars: [:], write: fast))
        #expect(try await !store.save(fixture(["dcs_1"]), avatars: [:], write: slow))
        #expect(store.load()?.decisions.map(\.id) == ["dcs_2"])
    }

    @Test("A write started before a clear never brings the snapshot back")
    func clearSupersedesStartedWrites() async throws {
        let store = makeStore()
        try await store.save(fixture(["dcs_1"]), avatars: ["blippy.png": Data([1])], write: store.startWrite())
        let started = store.startWrite()

        #expect(try await store.clear())
        #expect(try await !store.save(fixture(["dcs_2"]), avatars: [:], write: started))
        #expect(store.load() == nil)
        #expect(!FileManager.default.fileExists(atPath: store.avatarURL("blippy.png").path))
        #expect(try await !store.clear())
        #expect(try await store.save(fixture(["dcs_3"]), avatars: [:], write: store.startWrite()))
    }

    @Test("Faces no row draws are deleted")
    func prunesFaces() async throws {
        let store = makeStore()
        try await store.save(fixture(["dcs_1"]), avatars: ["blippy.png": Data([1])], write: store.startWrite())

        try await store.save(fixture([]), avatars: [:], write: store.startWrite())

        #expect(!FileManager.default.fileExists(atPath: store.avatarURL("blippy.png").path))
    }

    private func makeStore() -> DecisionsSnapshotStore {
        DecisionsSnapshotStore(
            directoryURL: FileManager.default.temporaryDirectory
                .appendingPathComponent("decisions-\(UUID().uuidString)", isDirectory: true)
        )
    }

    private func fixture(_ ids: [String]) -> DecisionsSnapshot {
        DecisionsSnapshot(
            serverID: "srv_test",
            decisions: ids.map { id in
                DecisionCard(
                    id: id,
                    captainID: "agent_blippy",
                    asker: "Blippy",
                    avatarFile: "blippy.png",
                    question: "Join Etsy Cyber Specials before midnight?",
                    due: "Due tonight",
                    createdAt: Date(timeIntervalSince1970: 1_800_000_000)
                )
            }
        )
    }
}
