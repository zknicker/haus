import AppKit

extension Parity {
    private struct AppearanceRequest: Decodable {
        let mode: String
        let textSize: String
        let pinnedTheme: String
    }

    struct AppearanceReport: Encodable {
        let mode: String
        let theme: String
        let textSize: String
        let windows: [String]
        let editorPoints: Double
        let keyboard: Bool
        let pinned: Bool
        let restored: Bool
        let persisted: Bool
        let focusReturned: Bool
    }

    static func appearance(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(AppearanceRequest.self, from: data)
        let preferences = AppearancePreferences.shared
        guard let window = surface.window, preferences.mode == .system, preferences.theme.id == "default",
            preferences.textSize == .default, surface.scene.light == 1,
            let target = AppearancePreferences.Mode(rawValue: request.mode),
            let size = AppearancePreferences.TextSize(rawValue: request.textSize),
            let pin = AppearancePreferences.themes.first(where: { $0.id == request.pinnedTheme }), let pinned = pin.pinned
        else { throw Failure(reason: "Expected a fresh private appearance profile and a valid request") }
        try lifetime.openWindow { _ in }
        try await wait("Open a second window") { lifetime.surfaces.count == 2 }
        let other = lifetime.surfaces[1]
        guard window.makeFirstResponder(surface.editor) else { throw Failure(reason: "Could not focus the composer") }
        surface.showAppearance()
        guard let panel = surface.activeDialog as? AppearancePanel, window.firstResponder === panel.mode,
            (surface.accessibilityChildren() as? [NSView]) == [panel], panel.accessibilitySubrole() == .dialog,
            panel.accessibilityLabel() == "Appearance", panel.mode.accessibilityLabel() == "Mode",
            panel.theme.cell?.accessibilityLabel() == "Theme", panel.textSize.cell?.accessibilityLabel() == "Text size"
        else { throw Failure(reason: "Appearance did not open as a labeled modal with Mode focused") }
        let keyboard = try tabLoop(panel, in: window)

        func looks(_ mode: AppearancePreferences.Mode) -> Bool {
            let light: Int32 = mode == .dark ? 0 : 1
            return [surface, other].allSatisfy { $0.scene.light == light }
        }
        let saved: AppearancePreferences.Mode = pinned == .dark ? .light : .dark
        try pick(saved, in: panel)
        guard looks(saved) else { throw Failure(reason: "\(saved.title) did not reach every window") }
        try choose(panel.theme, pin.title)
        let pinShown = panel.mode.selectedSegment == AppearancePreferences.Mode.allCases.firstIndex(of: pinned)
        guard !panel.mode.isEnabled, pinShown, looks(pinned), preferences.mode == saved, !panel.status.isHidden
        else { throw Failure(reason: "\(pin.title) did not pin \(pinned.title) in every window") }
        try choose(panel.theme, "Haus")
        guard panel.mode.isEnabled, preferences.mode == saved, looks(saved) else {
            throw Failure(reason: "Haus did not restore the saved mode")
        }
        try pick(target, in: panel)
        try choose(panel.textSize, size.title)
        let points = Double(surface.editor.font?.pointSize ?? 0)
        guard looks(target), preferences.mode == target, preferences.textSize == size,
            abs(points - 14 * Double(size.scale)) < 0.01, panel.status.isHidden
        else { throw Failure(reason: "Mode or text size did not reach every window") }
        let third = try lifetime.openWindow { _ in }
        let reread = AppearancePreferences(Parity.preferences)
        let persisted = third.scene.light == surface.scene.light && reread.mode == target
            && reread.textSize == size && reread.theme.id == "default"
        try capture(surface, to: output.appendingPathComponent("nova.png"))
        try hit(panel.done, in: surface)
        guard surface.activeDialog == nil, window.firstResponder === surface.editor else {
            throw Failure(reason: "Done did not close Appearance and return focus to the composer")
        }
        return AppearanceReport(
            mode: preferences.mode.rawValue, theme: preferences.theme.id, textSize: preferences.textSize.rawValue,
            windows: lifetime.surfaces.map { $0.scene.light == 0 ? "dark" : "light" }, editorPoints: points,
            keyboard: keyboard, pinned: true, restored: true, persisted: persisted, focusReturned: true)
    }

    private static func tabLoop(_ panel: AppearancePanel, in window: NSWindow) throws -> Bool {
        // Tab over popups follows the Mac's Keyboard Navigation setting, so walk the loop directly.
        let expected: [NSView] = [panel.mode, panel.theme, panel.textSize, panel.done]
        for (index, view) in expected.enumerated() {
            guard view.nextKeyView === expected[(index + 1) % expected.count], window.makeFirstResponder(view),
                window.firstResponder === view
            else { throw Failure(reason: "Appearance key loop breaks at \(index)") }
        }
        guard window.makeFirstResponder(panel.mode) else { throw Failure(reason: "Mode lost focus") }
        return true
    }

    private static func pick(_ mode: AppearancePreferences.Mode, in panel: AppearancePanel) throws {
        guard panel.mode.isEnabled, let index = AppearancePreferences.Mode.allCases.firstIndex(of: mode) else {
            throw Failure(reason: "Mode is unavailable")
        }
        panel.mode.selectedSegment = index
        guard panel.mode.sendAction(panel.mode.action, to: panel.mode.target),
            AppearancePreferences.shared.mode == mode
        else { throw Failure(reason: "Mode did not commit \(mode.title)") }
    }

    private static func choose(_ popup: NSPopUpButton, _ title: String) throws {
        guard popup.isEnabled, let menu = popup.menu, let item = menu.item(withTitle: title), item.isEnabled else {
            throw Failure(reason: "\(popup.accessibilityLabel() ?? "Menu") does not offer \(title)")
        }
        menu.performActionForItem(at: menu.index(of: item))
        guard popup.titleOfSelectedItem == title, popup.cell?.accessibilityValue() as? String == title else {
            throw Failure(reason: "\(popup.accessibilityLabel() ?? "Menu") did not commit \(title)")
        }
    }
}
