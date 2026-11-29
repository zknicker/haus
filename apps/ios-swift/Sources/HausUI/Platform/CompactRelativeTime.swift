import Foundation

/// The compact "now / 5m / 3h / 2d / Aug 18" age used by dense rows such as
enum HausCompactRelativeTime {
    static func label(for date: Date, now: Date = .now) -> String {
        let seconds = max(0, Int(now.timeIntervalSince(date)))
        if seconds < 60 { return "now" }
        if seconds < 3_600 { return "\(seconds / 60)m" }
        if seconds < 86_400 { return "\(seconds / 3_600)h" }
        if seconds < 604_800 { return "\(seconds / 86_400)d" }
        return date.formatted(.dateTime.month(.abbreviated).day())
    }

    /// When `label(for:now:)` next reads differently after `now`, or nil once
    /// it has settled on a calendar date. A view with no clock of its own,
    /// such as a widget, schedules a redraw at each change.
    static func nextChange(for date: Date, after now: Date) -> Date? {
        let seconds = max(0, now.timeIntervalSince(date))
        let step: TimeInterval
        switch seconds {
        case ..<3_600: step = 60
        case ..<86_400: step = 3_600
        case ..<604_800: step = 86_400
        default: return nil
        }
        return date.addingTimeInterval((floor(seconds / step) + 1) * step)
    }
}
