import AppKit

/// Settings › Appearance for this Mac: Mode, Theme and Text size. Each choice applies at
/// once to every open window; Done or Escape returns focus to where it opened from.
@MainActor final class AppearancePanel: SurfaceDialog {
    let mode = NSSegmentedControl(
        labels: AppearancePreferences.Mode.allCases.map(\.title), trackingMode: .selectOne, target: nil, action: nil)
    let theme = NSPopUpButton(frame: .zero, pullsDown: false)
    let textSize = NSPopUpButton(frame: .zero, pullsDown: false)
    private(set) lazy var done = button("Done", #selector(finish), key: "\r")
    private let preferences: AppearancePreferences
    private var titles: [NSTextField] = []

    init(_ preferences: AppearancePreferences) {
        self.preferences = preferences
        super.init(title: "Appearance")
        cardSize = CGSize(width: 400, height: 244)
        mode.target = self
        mode.action = #selector(pickMode)
        theme.addItems(withTitles: AppearancePreferences.themes.map(\.title))
        textSize.addItems(withTitles: AppearancePreferences.TextSize.allCases.map(\.title))
        for (control, title) in [(mode, "Mode"), (theme, "Theme"), (textSize, "Text size")] as [(NSControl, String)] {
            control.identifier = .init("appearance." + title.lowercased().replacingOccurrences(of: " ", with: "-"))
            control.setAccessibilityLabel(title)
            control.cell?.setAccessibilityLabel(title)
            let label = NSTextField(labelWithString: title)
            label.setAccessibilityElement(false)
            titles.append(label)
            card.addSubview(label)
            card.addSubview(control)
        }
        theme.target = self
        theme.action = #selector(pickTheme)
        textSize.target = self
        textSize.action = #selector(pickTextSize)
        sync()
    }

    required init?(coder: NSCoder) { fatalError("No storyboard") }

    override var keyLoop: [NSView] { [mode, theme, textSize, done] }

    /// Shows the stored choices, including a change made from another window.
    func sync() {
        let pinned = preferences.theme.pinned
        let shown = AppearancePreferences.Mode.allCases.firstIndex(of: preferences.effectiveMode) ?? 0
        if mode.selectedSegment != shown { mode.selectedSegment = shown }
        mode.isEnabled = pinned == nil
        mode.setAccessibilityHelp(pinned.map { preferences.theme.title + " is always " + $0.title.lowercased() })
        let themeIndex = AppearancePreferences.themes.firstIndex(of: preferences.theme) ?? 0
        if theme.indexOfSelectedItem != themeIndex { theme.selectItem(at: themeIndex) }
        let sizeIndex = AppearancePreferences.TextSize.allCases.firstIndex(of: preferences.textSize) ?? 1
        if textSize.indexOfSelectedItem != sizeIndex { textSize.selectItem(at: sizeIndex) }
        show(pinned.map { preferences.theme.title + " is always " + $0.title.lowercased()
            + ". Your mode returns with another theme." })
    }

    override func layout() {
        super.layout()
        for (row, (label, control)) in zip(titles, [mode, theme, textSize] as [NSControl]).enumerated() {
            let y = cardSize.height - 88 - CGFloat(row) * 40
            label.frame = CGRect(x: 20, y: y + 4, width: 110, height: 18)
            control.frame = CGRect(x: 140, y: y, width: cardSize.width - 160, height: 26)
        }
        status.frame = CGRect(x: 20, y: 52, width: cardSize.width - 40, height: 30)
        done.frame = CGRect(x: cardSize.width - 108, y: 14, width: 92, height: 32)
    }

    @objc func finish() { dismiss() }

    @objc private func pickMode() {
        guard preferences.theme.pinned == nil, AppearancePreferences.Mode.allCases.indices.contains(mode.selectedSegment)
        else { return sync() }
        preferences.mode = AppearancePreferences.Mode.allCases[mode.selectedSegment]
    }

    @objc private func pickTheme() {
        guard AppearancePreferences.themes.indices.contains(theme.indexOfSelectedItem) else { return sync() }
        preferences.theme = AppearancePreferences.themes[theme.indexOfSelectedItem]
        sync()
    }

    @objc private func pickTextSize() {
        guard AppearancePreferences.TextSize.allCases.indices.contains(textSize.indexOfSelectedItem) else { return sync() }
        preferences.textSize = AppearancePreferences.TextSize.allCases[textSize.indexOfSelectedItem]
    }
}
