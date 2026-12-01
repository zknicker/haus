import Foundation
import Testing
@testable import HausModels

@Suite("Decisions snapshot store")
struct DecisionsSnapshotStoreTests {
    @Test("A saved snapshot and its faces read back for the widget")
    func roundTrip() throws {
        let store = makeStore()
        let snapshot = fixture()

        try store.save(snapshot, avatars: ["blippy.png": Data([1, 2, 3])])

        #expect(store.load() == snapshot)
        #expect(try Data(contentsOf: store.avatarURL("blippy.png")) == Data([1, 2, 3]))
    }

    @Test("Clearing deletes the snapshot and its faces, so the widget reads signed out")
    func clearRemovesEverything() throws {
        let store = makeStore()
        try store.save(fixture(), avatars: ["blippy.png": Data([1])])

        #expect(try store.clear())
        #expect(store.load() == nil)
        #expect(!FileManager.default.fileExists(atPath: store.avatarURL("blippy.png").path))
        #expect(try !store.clear())
    }

    private func makeStore() -> DecisionsSnapshotStore {
        DecisionsSnapshotStore(
            directoryURL: FileManager.default.temporaryDirectory
                .appendingPathComponent("decisions-\(UUID().uuidString)", isDirectory: true)
        )
    }

    private func fixture() -> DecisionsSnapshot {
        DecisionsSnapshot(
            serverID: "srv_test",
            openCount: 1,
            inProgressCount: 0,
            answeredTodayCount: 0,
            decisions: [
                DecisionCard(
                    id: "decision_1",
                    captainID: "agent_blippy",
                    asker: "Blippy",
                    avatarFile: "blippy.png",
                    question: "Join Etsy Cyber Specials before midnight?",
                    evidence: "Five best sellers qualify",
                    options: ["Enroll all five", "Skip this year"],
                    recommended: 0,
                    isUrgent: true,
                    due: "Due tonight",
                    createdAt: Date(timeIntervalSince1970: 1_800_000_000)
                ),
            ]
        )
    }
}
