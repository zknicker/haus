import AppKit
import NovaClient

extension Surface: NSMenuItemValidation {
    private typealias Destination = (Tabs) -> Navigation?

    func installNavigation(go: NSMenu, tab: NSMenu) {
        func add(
            _ menu: NSMenu, _ title: String, _ key: String, _ modifiers: NSEvent.ModifierFlags = .command,
            _ destination: @escaping Destination
        ) {
            let item = menu.addItem(
                withTitle: title, action: #selector(performNavigation), keyEquivalent: key)
            item.keyEquivalentModifierMask = modifiers
            item.target = self
            item.representedObject = destination
        }
        add(go, "Back", "[") { $0.canBack ? .back : nil }
        add(go, "Forward", "]") { $0.canForward ? .forward : nil }
        add(tab, "Close Tab", "w") { $0.pages.count > 1 ? .close($0.active) : nil }
        add(tab, "Reopen Closed Tab", "t", [.command, .shift]) { $0.canReopen ? .reopen : nil }
        tab.addItem(.separator())
        for (title, key, step) in [
            ("Select Next Tab", NSRightArrowFunctionKey, 1),
            ("Select Previous Tab", NSLeftArrowFunctionKey, -1),
        ] {
            add(tab, title, String(UnicodeScalar(key)!), [.command, .option]) { tabs in
                let count = tabs.pages.count
                return count > 1 ? .select((tabs.active + count + step) % count) : nil
            }
        }
        tab.addItem(.separator())
        for i in 1...8 {
            add(tab, "Select Tab \(i)", String(i)) { $0.pages.count >= i ? .select(i - 1) : nil }
        }
        add(tab, "Select Last Tab", "9") { $0.pages.count > 1 ? .select($0.pages.count - 1) : nil }
    }

    func validateMenuItem(_ item: NSMenuItem) -> Bool {
        guard let destination = item.representedObject as? Destination else { return true }
        return destination(client.tabs) != nil
    }

    @objc private func performNavigation(_ item: NSMenuItem) {
        guard let destination = item.representedObject as? Destination,
            let action = destination(client.tabs)
        else { return }
        navigate(action)
    }
}

final class TargetButton: NSButton {
    var modifiers: NSEvent.ModifierFlags = []
    var middle = false

    override func mouseDown(with event: NSEvent) {
        modifiers = event.modifierFlags
        defer { modifiers = [] }
        super.mouseDown(with: event)
    }

    override func otherMouseDown(with event: NSEvent) {
        guard event.buttonNumber == 2 else { return super.otherMouseDown(with: event) }
        middle = true
        defer { middle = false }
        performClick(nil)
    }
}
