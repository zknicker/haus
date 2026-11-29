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

    /// When a view with no clock of its own, such as a widget, redraws the
    /// ages of `dates`, starting at `now`: every five minutes while the
    /// youngest reads in minutes, then at each label change, at most `limit`
    /// instants. `isSettled` says no label changes after the last one.
    static func redraws(for dates: [Date], from now: Date, limit: Int) -> (instants: [Date], isSettled: Bool) {
        var instants = [now]
        var next = nextRedraw(for: dates, after: now)
        while let instant = next, instants.count < limit {
            instants.append(instant)
            next = nextRedraw(for: dates, after: instant)
        }
        return (instants, next == nil)
    }

    private static let minuteRedrawSpacing: TimeInterval = 300

    private static func nextRedraw(for dates: [Date], after now: Date) -> Date? {
        if let youngest = dates.max(), now.timeIntervalSince(youngest) < 3_600 {
            return min(now.addingTimeInterval(minuteRedrawSpacing), youngest.addingTimeInterval(3_600))
        }
        return dates.compactMap { nextChange(for: $0, after: now) }.min()
    }
}
