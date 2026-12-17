import AppKit

extension GalleryView {
    func calendarAccessibility(in window: NSWindow) -> NSAccessibilityElement? {
        guard scene.state.due_calendar.month != 0,
            let panel = scene.accessibleItems.first(where: { $0.type == .card })
        else { return nil }
        let group = NSAccessibilityElement()
        group.setAccessibilityRole(.group)
        group.setAccessibilityLabel("Due date calendar")
        group.setAccessibilityParent(self)
        group.setAccessibilityFrame(window.convertToScreen(convert(panel.bounds, to: nil)))
        return group
    }

    func configureCalendarAccessibility(_ element: AccessibleControl, _ command: Command) {
        let calendar = scene.state.due_calendar
        switch command.action {
        case .dueDate:
            element.setAccessibilityValue(calendar.selected == 0 ? nil : IssueCalendar.spokenDay(calendar.selected))
        case .calendarDay:
            element.setAccessibilityRole(.button)
            element.setAccessibilityLabel(IssueCalendar.spokenDay(command.value))
            element.setAccessibilityValue(nil)
            element.setAccessibilityValueDescription(command.value == calendar.today ? "Today" : nil)
            element.setAccessibilityHelp("Use the arrow keys to move between days. Return sets the due date.")
        default: break
        }
    }
}
