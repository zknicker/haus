import AppKit

/// How Haus looks on this Mac. Every choice applies at once to every Nova window and is
/// kept per device, never synced to the Server. Keys and ids match the web app's.
@MainActor final class AppearancePreferences {
    enum Mode: String, CaseIterable {
        case system, light, dark
        var title: String { rawValue.capitalized }
    }

    enum TextSize: String, CaseIterable {
        case small, `default`, large, larger
        var title: String { rawValue.capitalized }
        /// Chrome text is 12, 13, 14 or 15 points; reading text scales with it.
        var scale: CGFloat { CGFloat(12 + (Self.allCases.firstIndex(of: self) ?? 1)) / 13 }
    }

    struct Theme: Equatable {
        let id: String
        let title: String
        let pinned: Mode?
    }

    static let themes = [
        Theme(id: "default", title: "Haus", pinned: nil), Theme(id: "oled", title: "OLED", pinned: nil),
        Theme(id: "charcoal", title: "Charcoal", pinned: nil), Theme(id: "catppuccin", title: "Catppuccin", pinned: nil),
        Theme(id: "gruvbox", title: "Gruvbox", pinned: nil), Theme(id: "everforest", title: "Everforest", pinned: nil),
        Theme(id: "nord", title: "Nord", pinned: nil), Theme(id: "one", title: "One", pinned: nil),
        Theme(id: "mauve", title: "Mauve", pinned: nil), Theme(id: "halloween", title: "Halloween", pinned: .dark),
        Theme(id: "christmas-eve", title: "Christmas Eve", pinned: .dark),
        Theme(id: "christmas-morning", title: "Christmas Morning", pinned: .light),
    ]
    static let changed = Notification.Name("chat.haus.nova.appearance")
    static let shared = AppearancePreferences(parity ? Parity.preferences : .standard)

    private let store: UserDefaults

    init(_ store: UserDefaults) { self.store = store }

    /// The saved mode. A theme that pins a mode overrides it without replacing it.
    var mode: Mode {
        get { store.string(forKey: Key.mode).flatMap(Mode.init) ?? .system }
        set { write(newValue.rawValue, Key.mode) }
    }

    var theme: Theme {
        get { Self.themes.first { $0.id == store.string(forKey: Key.theme) } ?? Self.themes[0] }
        set { write(newValue.id, Key.theme) }
    }

    var textSize: TextSize {
        get { store.string(forKey: Key.textSize).flatMap(TextSize.init) ?? .default }
        set { write(newValue.rawValue, Key.textSize) }
    }

    var effectiveMode: Mode { theme.pinned ?? mode }

    func appearance(system: NSAppearance?) -> NSAppearance? {
        switch effectiveMode {
        case .system: system
        case .light: NSAppearance(named: .aqua)
        case .dark: NSAppearance(named: .darkAqua)
        }
    }

    private func write(_ value: String, _ key: String) {
        guard store.string(forKey: key) != value else { return }
        store.set(value, forKey: key)
        NotificationCenter.default.post(name: Self.changed, object: self)
    }

    private enum Key {
        static let mode = "the-haus-theme"
        static let theme = "haus.color-theme"
        static let textSize = "haus.text-size"
    }
}

extension Scene {
    var textScale: CGFloat { AppearancePreferences.shared.textSize.scale }
}

extension Surface {
    /// Applies the stored appearance now and whenever any window changes it.
    func followAppearance() {
        NotificationCenter.default.addObserver(
            self, selector: #selector(appearanceChanged), name: AppearancePreferences.changed, object: nil)
        appearanceChanged()
    }

    @objc func appearanceChanged() {
        // Comparisons pin System to a fixed look so captures never depend on the desktop.
        let system = parity ? NSAppearance(named: Parity.sending ? .darkAqua : .aqua) : nil
        let next = AppearancePreferences.shared.appearance(system: system)
        if window?.appearance?.name != next?.name { window?.appearance = next }
        (activeDialog as? AppearancePanel)?.sync()
        refresh()
    }

    @objc func showAppearance() {
        guard activeDialog == nil, window != nil else { return }
        let panel = AppearancePanel(.shared)
        panel.present(in: self, focus: panel.mode.isEnabled ? panel.mode : panel.theme)
    }
}
