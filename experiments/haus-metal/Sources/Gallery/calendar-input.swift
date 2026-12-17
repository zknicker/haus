import AppKit

extension GalleryView {
    func handleCalendarAction(_ item: Command) -> Bool {
        let current = scene.state.due_calendar
        switch item.action {
        case .dueDate:
            scene.updateDueCalendar(IssueCalendar.open(current))
            focusCalendarDay()
        case .calendarMonth:
            guard current.month != 0 else { return true }
            moveCalendar(to: IssueCalendar.step(current.focused, by: Int(item.value), component: .month))
            focus(scene.controls.first { $0.id == item.id } ?? currentCalendarDay)
        case .calendarDay:
            guard current.month == item.value / 100 else { return true }
            closeCalendar(selection: item.value)
        case .calendarClear:
            closeCalendar(selection: 0)
        default: return false
        }
        return true
    }

    func handleCalendarKey(_ event: NSEvent) -> Bool {
        guard let item = scene.focused, item.action == .calendarDay,
            event.modifierFlags.intersection([.command, .control, .option]).isEmpty
        else { return false }
        let month = scene.state.due_calendar
        let rtl = month.right_to_left != 0
        let target: Int32
        switch event.keyCode {
        case 123: target = IssueCalendar.step(item.value, by: rtl ? 1 : -1, component: .day)
        case 124: target = IssueCalendar.step(item.value, by: rtl ? -1 : 1, component: .day)
        case 125: target = IssueCalendar.step(item.value, by: 7, component: .day)
        case 126: target = IssueCalendar.step(item.value, by: -7, component: .day)
        case 115: target = month.month * 100 + 1
        case 119: target = month.month * 100 + month.days
        case 116, 121:
            let amount = event.keyCode == 116 ? -1 : 1
            let component: Calendar.Component = event.modifierFlags.contains(.shift) ? .year : .month
            target = IssueCalendar.step(item.value, by: amount, component: component)
        default: return false
        }
        moveCalendar(to: target)
        focusCalendarDay()
        return true
    }

    @discardableResult func dismissCalendar() -> Bool {
        guard scene.state.due_calendar.month != 0 else { return false }
        closeCalendar(selection: scene.state.due_calendar.selected)
        return true
    }

    func updateCalendarFocus(_ day: Int32) {
        if scene.state.due_calendar.focused != day { moveCalendar(to: day) }
    }

    private var currentCalendarDay: Command? {
        scene.controls.first { $0.action == .calendarDay && $0.value == scene.state.due_calendar.focused }
    }

    private func moveCalendar(to day: Int32) {
        let calendar = scene.state.due_calendar
        scene.updateDueCalendar(IssueCalendar.project(focus: day, selected: calendar.selected, today: calendar.today))
    }

    private func focusCalendarDay() { focus(currentCalendarDay, presentsTooltip: false) }

    private func closeCalendar(selection: Int32) {
        var next = GalleryCalendar()
        next.selected = selection
        next.today = scene.state.due_calendar.today
        scene.updateDueCalendar(next)
        focus(scene.controls.first { $0.action == .dueDate }, presentsTooltip: false)
    }
}
