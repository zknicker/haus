import Foundation
@testable import HausModels
@testable import HausUI
import Testing

/// The per-device "When a Task is working, new messages" choice, under the App's own key.
struct TaskDeliveryPreferenceTests {
    @Test func itReadsTheStoredChoiceAndStartsAtSteer() throws {
        let suite = "haus.tests.task-delivery.\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }

        #expect(TaskDeliveryPreference.current(in: defaults) == .steer)
        defaults.set("queue", forKey: TaskDeliveryPreference.storageKey)
        #expect(TaskDeliveryPreference.current(in: defaults) == .queue)
        defaults.set("later", forKey: TaskDeliveryPreference.storageKey)
        #expect(TaskDeliveryPreference.current(in: defaults) == .steer)
        #expect(TaskDeliveryPreference.storageKey == "haus.tasks.delivery")
        #expect(TaskDeliveryMode.allCases.map(\.rawValue) == ["steer", "interrupt", "queue"])
    }
}
