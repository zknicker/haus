import AppKit

@MainActor enum IssueCalendar {
    static let minimum: Int32 = 19_000_101
    static let maximum: Int32 = 20_991_231

    static var local: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.locale = .autoupdatingCurrent
        calendar.firstWeekday = Calendar.autoupdatingCurrent.firstWeekday
        calendar.timeZone = .autoupdatingCurrent
        return calendar
    }

    static func key(for value: Date, in calendar: Calendar) -> Int32 {
        let date = calendar.dateComponents([.year, .month, .day], from: value)
        return Int32(date.year! * 10_000 + date.month! * 100 + date.day!)
    }

    static func date(for key: Int32, in calendar: Calendar) -> Date {
        calendar.date(
            from: DateComponents(
                year: Int(key / 10_000), month: Int(key / 100 % 100), day: Int(key % 100), hour: 12))!
    }

    static func open(_ previous: GalleryCalendar) -> GalleryCalendar {
        let now = key(for: Date(), in: local)
        return project(focus: previous.selected == 0 ? now : previous.selected, selected: previous.selected, today: now)
    }

    static func project(focus: Int32, selected: Int32, today: Int32, in calendar: Calendar = local) -> GalleryCalendar {
        let focused = min(maximum, max(minimum, focus))
        let month = focused / 100
        let first = date(for: month * 100 + 1, in: calendar)
        let previous = calendar.date(byAdding: .month, value: -1, to: first)!
        let firstWeekday = calendar.firstWeekday
        let leading = (calendar.component(.weekday, from: first) - firstWeekday + 7) % 7
        let days = calendar.range(of: .day, in: .month, for: first)!.count
        let previousDays = calendar.range(of: .day, in: .month, for: previous)!.count
        let navigation: Int32 = (month > minimum / 100 ? 1 : 0) | (month < maximum / 100 ? 2 : 0)
        return GalleryCalendar(
            month: month, days: Int32(days), previous_days: Int32(previousDays),
            leading: Int32(leading), first_weekday: Int32(firstWeekday - 1),
            today: today, selected: selected, focused: focused, navigation: navigation,
            right_to_left: calendar.locale?.language.characterDirection == .rightToLeft ? 1 : 0)
    }

    static func step(
        _ value: Int32, by amount: Int, component: Calendar.Component, in calendar: Calendar = local
    ) -> Int32 {
        guard let next = calendar.date(byAdding: component, value: amount, to: date(for: value, in: calendar))
        else { return value }
        return min(maximum, max(minimum, key(for: next, in: calendar)))
    }

    static func text(_ format: String, _ value: Int32) -> String {
        switch format {
        case "calendar-month": return monthFormat.string(from: date(for: value * 100 + 1, in: local))
        case "calendar-weekday": return local.veryShortStandaloneWeekdaySymbols[Int(value)]
        case "calendar-day": return value.formatted()
        case "due-date": return value == 0 ? "Due date" : dueFormat.string(from: date(for: value, in: local))
        default: preconditionFailure(format)
        }
    }

    static func spokenDay(_ value: Int32) -> String {
        spokenFormat.string(from: date(for: value, in: local))
    }

    private static let monthFormat = formatter(template: "MMMM y")
    private static let dueFormat = formatter(template: "MMM d")
    private static let spokenFormat = formatter(template: "EEEE MMMM d y")

    private static func formatter(template: String) -> DateFormatter {
        let formatter = DateFormatter()
        formatter.locale = .autoupdatingCurrent
        formatter.calendar = local
        formatter.timeZone = .autoupdatingCurrent
        formatter.setLocalizedDateFormatFromTemplate(template)
        return formatter
    }
}
