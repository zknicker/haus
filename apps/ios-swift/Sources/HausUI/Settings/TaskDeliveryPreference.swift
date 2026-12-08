import HausModels
import SwiftUI

/// How this device's messages reach a working Task: desktop's per-device
/// "When a Task is working, new messages" preference, under the App's own key.
/// Task-chat sends carry it; no other chat reads it.
public enum TaskDeliveryPreference {
    public static let storageKey = "haus.tasks.delivery"
    public static let defaultValue = TaskDeliveryMode.steer
    public static let title = "Working Tasks"
    public static let footer = "When a Task is working, Steer reaches it at its next step, Interrupt stops the current turn, and Queue waits for the turn to end."

    /// The stored choice, Steer when nothing valid is stored.
    public static func current(in defaults: UserDefaults = .standard) -> TaskDeliveryMode {
        defaults.string(forKey: storageKey).flatMap(TaskDeliveryMode.init(rawValue:)) ?? defaultValue
    }

    static func label(_ mode: TaskDeliveryMode) -> String {
        switch mode {
        case .steer: "Steer"
        case .interrupt: "Interrupt"
        case .queue: "Queue"
        }
    }
}

/// General's Tasks section: one picker row, its explanation in the footer.
public struct TaskDeliveryPreferenceSection: View {
    @AppStorage(TaskDeliveryPreference.storageKey)
    private var mode = TaskDeliveryPreference.defaultValue

    public init() {}

    public var body: some View {
        SettingsSection("Tasks", footer: TaskDeliveryPreference.footer) {
            SettingsListGroup {
                PickerRow(
                    TaskDeliveryPreference.title,
                    value: mode,
                    icon: .tasks,
                    options: TaskDeliveryMode.allCases.map { ($0, TaskDeliveryPreference.label($0)) },
                    showsDivider: false
                ) { mode = $0 }
            }
        }
    }
}

#Preview("Tasks section") {
    ScrollView { TaskDeliveryPreferenceSection().padding() }
}

#Preview("Tasks section, accessibility size") {
    ScrollView { TaskDeliveryPreferenceSection().padding() }
        .dynamicTypeSize(.accessibility3)
}
