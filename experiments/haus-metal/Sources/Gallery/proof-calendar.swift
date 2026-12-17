import AppKit

extension Proof {
    func checkIssueDueDate() throws {
        try checkLocalCalendarArithmetic()
        try open("Date & time", "Due date")
        let trigger = try find("Due date")
        guard trigger.action == .dueDate, view.datePicker.isHidden, scene.state.due_calendar.selected == 0 else {
            throw GalleryError.failed("The Issue opens through its inline due-date trigger")
        }
        view.focus(trigger)
        try key("@enter")
        let start = scene.state.due_calendar
        guard scene.modal, start.selected == 0, start.focused == start.today,
            let day = scene.focused, day.action == .calendarDay, day.value == start.today,
            let box = view.accessibilityChildren()?.first as? NSAccessibilityElement,
            box.accessibilityLabel() == "Due date calendar",
            view.elements[day.id]?.accessibilityLabel() == IssueCalendar.spokenDay(start.today),
            view.elements[day.id]?.accessibilityValueDescription() == "Today"
        else { throw GalleryError.failed("Open onto today with the calendar scope and a named day") }
        try validateControls()
        try save("Issue due date calendar")
        try key("@end")
        let end = start.month * 100 + start.days
        guard scene.focused?.value == end else { throw GalleryError.failed("End should reach the last day") }
        try key(start.right_to_left == 0 ? "@right" : "@left")
        let next = IssueCalendar.step(end, by: 1, component: .day)
        guard scene.focused?.value == next, scene.state.due_calendar.month == next / 100 else {
            throw GalleryError.failed("Day arrows should cross month boundaries")
        }
        try key("@back")
        guard scene.focused?.title == "Next month" else {
            throw GalleryError.failed("The day grid should have one Tab stop")
        }
        try key("@tab")
        guard scene.focused?.value == next else { throw GalleryError.failed("Tab returns to the active day") }
        try key("@enter")
        guard !scene.modal, scene.state.due_calendar.selected == next, scene.focused?.id == trigger.id,
            view.elements[trigger.id]?.accessibilityValue() as? String == IssueCalendar.spokenDay(next)
        else { throw GalleryError.failed("Return commits a local date and restores the trigger") }

        try click(trigger)
        guard scene.focused?.value == next, scene.focused?.selected != 0 else {
            throw GalleryError.failed("Reopening should focus the selected date")
        }
        try press("Previous month")
        guard scene.state.due_calendar.month == start.month, scene.focused?.title == "Previous month" else {
            throw GalleryError.failed("The previous-month button pages the grid and stays focused")
        }
        try key("@escape")
        guard !scene.modal, scene.state.due_calendar.selected == next, scene.focused?.id == trigger.id else {
            throw GalleryError.failed("Escape should keep the committed date")
        }

        try click(trigger)
        try pointerClick(at: CGPoint(x: scene.size.width - 16, y: scene.size.height - 16))
        guard !scene.modal, scene.state.due_calendar.selected == next else {
            throw GalleryError.failed("Outside dismissal should keep the committed date")
        }
        try click(trigger)
        guard let second = scene.controls.first(where: { $0.action == .calendarDay && $0.value == next + 1 }) else {
            throw GalleryError.failed("Missing second day in the next month")
        }
        try click(second)
        guard !scene.modal, scene.state.due_calendar.selected == second.value,
            let clear = try view.elements[find("Clear due date").id], clear.accessibilityPerformPress(),
            scene.state.due_calendar.selected == 0, scene.focused?.id == trigger.id,
            !scene.controls.contains(where: { $0.action == .calendarClear })
        else { throw GalleryError.failed("Pointer selects a day and the separate AX action clears it") }
    }

    private func checkLocalCalendarArithmetic() throws {
        var calendar = Calendar(identifier: .gregorian)
        calendar.locale = Locale(identifier: "en_GB")
        calendar.timeZone = TimeZone(identifier: "America/New_York")!
        calendar.firstWeekday = 2
        let leap = IssueCalendar.project(focus: 20_240_229, selected: 0, today: 20_240_218, in: calendar)
        guard leap.days == 29, leap.leading == 3, leap.first_weekday == 1,
            IssueCalendar.step(20_240_131, by: 1, component: .month, in: calendar) == 20_240_229,
            IssueCalendar.step(20_240_309, by: 1, component: .day, in: calendar) == 20_240_310,
            IssueCalendar.step(IssueCalendar.minimum, by: -1, component: .day, in: calendar)
                == IssueCalendar.minimum
        else { throw GalleryError.failed("Calendar month boundaries, leap day, or DST") }
    }
}
