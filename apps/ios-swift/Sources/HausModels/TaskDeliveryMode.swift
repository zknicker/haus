import Foundation

/// How a message reaches a Task's agent while it works (`task-delivery.ts`, ADR 0062):
/// at its next step, by stopping the current turn, or after the turn ends.
public enum TaskDeliveryMode: String, CaseIterable, Codable, Hashable, Sendable {
    case steer
    case interrupt
    case queue
}
