import AppKit

final class TargetButton: NSButton {
    var modifiers: NSEvent.ModifierFlags = []
    var middle = false
    private(set) var trackingID: NSUserInterfaceItemIdentifier?
    var isRecovery: Bool { controlAction == .restore || controlAction == .discard }

    private var surface: Surface? { superview as? Surface }
    private var hoverArea: NSTrackingArea?

    private var controlAction: Action? {
        guard let controls = surface?.scene.controls, controls.indices.contains(tag) else { return nil }
        return controls[tag].action
    }

    override func accessibilityRole() -> NSAccessibility.Role? {
        controlAction == .newMenu || controlAction == .account || controlAction == .rowMenu ? .popUpButton : super.accessibilityRole()
    }

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let hoverArea { removeTrackingArea(hoverArea) }
        let area = NSTrackingArea(
            rect: .zero, options: [.activeInKeyWindow, .mouseEnteredAndExited, .inVisibleRect], owner: self)
        addTrackingArea(area)
        hoverArea = area
    }

    override func mouseEntered(with event: NSEvent) {
        guard isEnabled else { return }
        surface?.scene.hover = identifier?.rawValue
        surface?.draw()
    }

    override func mouseExited(with event: NSEvent) {
        if surface?.scene.hover == identifier?.rawValue {
            surface?.scene.hover = nil
            surface?.draw()
        }
    }

    override var acceptsFirstResponder: Bool { isEnabled }

    override func becomeFirstResponder() -> Bool {
        guard super.becomeFirstResponder() else { return false }
        surface?.scene.keyboardNavigation = NSApp.currentEvent?.type != .leftMouseDown
        surface?.scene.focus = identifier?.rawValue
        surface?.draw()
        return true
    }

    override func resignFirstResponder() -> Bool {
        guard super.resignFirstResponder() else { return false }
        surface?.scene.focus = nil
        surface?.draw()
        return true
    }

    override func keyDown(with event: NSEvent) {
        surface?.scene.keyboardNavigation = true
        if controlAction == .pick, event.keyCode == 48, event.modifierFlags.contains(.shift),
            event.modifierFlags.intersection([.command, .option, .control]).isEmpty,
            surface?.moveHomeFocus(from: self, backwards: true) == true { return }
        if isEnabled, let controlAction,
            [.commands, .rowMenu, .newMenu, .sectionEntry, .account, .newTab, .toggleSidebar, .back, .forward,
             .section, .selectTab, .selectPage, .closeTab, .closePage].contains(controlAction),
            event.keyCode == 36 || event.keyCode == 49,
            event.modifierFlags.intersection([.command, .option, .control]).isEmpty
        {
            performClick(nil)
            return
        }
        if surface?.sidebarKey(self, event) != true { super.keyDown(with: event) }
    }

    override func menu(for event: NSEvent) -> NSMenu? {
        surface?.tabMenu(self) ?? surface?.sidebarMenu(self) ?? super.menu(for: event)
    }

    override func mouseDown(with event: NSEvent) {
        guard isEnabled, let owner = surface else { return }
        let id = identifier
        trackingID = id
        modifiers = event.modifierFlags
        owner.scene.keyboardNavigation = false
        owner.scene.pressed = id?.rawValue
        owner.scene.hover = id?.rawValue
        owner.draw()
        defer {
            trackingID = nil
            modifiers = []
            owner.scene.pressed = nil
            owner.draw()
        }
        if controlAction == .selectTab, owner.dragTab(from: self, event: event) { return }
        super.mouseDown(with: event)
    }

    override func highlight(_ flag: Bool) {
        super.highlight(flag)
        guard let owner = surface else { return }
        owner.scene.pressed = flag ? identifier?.rawValue : nil
        owner.draw()
    }

    override func otherMouseDown(with event: NSEvent) {
        guard event.buttonNumber == 2 else { return super.otherMouseDown(with: event) }
        middle = true
        defer { middle = false }
        performClick(nil)
    }
}
