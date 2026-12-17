import AppKit

extension GalleryView {
    func configureStatusReadout(_ element: AccessibleControl, _ command: Command) -> Bool {
        guard command.type == .readout, command.semanticRole == .progress else { return false }
        if command.action == .amount {
            element.setAccessibilityRole(.levelIndicator)
            element.setAccessibilityMinValue(0)
            element.setAccessibilityMaxValue(100)
            element.setAccessibilityValue(Int(command.value))
            element.setAccessibilityValueDescription("\(command.value)%")
            return true
        }
        guard command.value < 0 else { return false }
        element.setAccessibilityRole(.progressIndicator)
        element.setAccessibilityMinValue(nil)
        element.setAccessibilityMaxValue(nil)
        element.setAccessibilityValue(nil)
        element.setAccessibilityValueDescription("In progress")
        return true
    }
}
