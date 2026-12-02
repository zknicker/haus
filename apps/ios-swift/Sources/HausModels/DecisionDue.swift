import Foundation

/// A Decision's optional due time as the person reads it. The time is only
/// a label (ADR 0065): "Due tonight", "Due tomorrow", and "Past due" once it
/// has gone by.
public struct DecisionDue: Hashable, Sendable {
    public let label: String
    public let isPast: Bool

    public init(_ label: String, isPast: Bool = false) {
        self.label = label
        self.isPast = isPast
    }

    public init?(dueAt: Date?, now: Date, calendar: Calendar = .current) {
        guard let dueAt else { return nil }
        guard dueAt > now else {
            self.init("Past due", isPast: true)
            return
        }
        let days = calendar.dateComponents(
            [.day],
            from: calendar.startOfDay(for: now),
            to: calendar.startOfDay(for: dueAt)
        ).day ?? 0
        let label = switch days {
        case 0: calendar.component(.hour, from: dueAt) >= 17 ? "Due tonight" : "Due today"
        case 1: "Due tomorrow"
        case 2...6: "Due \(dueAt.formatted(.dateTime.weekday(.wide)))"
        default: "Due \(dueAt.formatted(.dateTime.month(.abbreviated).day()))"
        }
        self.init(label)
    }
}
