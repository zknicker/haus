import AppKit

struct SettingsSliderRange {
    let steps: Int32
    let index: Int32
    let label: String
}

extension Scene {
    func settingsSlider(_ item: Command) -> SettingsSliderRange? {
        guard item.semanticRole == .slider,
            let frame = items.first(where: {
                $0.type == .controlFrame && $0.semanticRole == .slider && $0.option == item.option
                    && $0.bounds == item.bounds
            }),
            frame.value > 0
        else { return nil }
        let index = (item.value * frame.value + 50) / 100
        let label = frame.text.map { String(cString: $0) } ?? "\(index)%"
        return SettingsSliderRange(steps: frame.value, index: index, label: label)
    }

    @discardableResult
    func setSettingsSlider(_ control: Command, _ range: SettingsSliderRange, index: Int32) -> Bool {
        // Callers may hold a captured command (e.g. from the start of a drag); `controls` only
        // contains enabled sliders, so a disabled one cannot write.
        guard controls.contains(where: { $0.id == control.id }) else { return false }
        let next = min(range.steps, max(0, index))
        let position = (next * 100 + range.steps / 2) / range.steps
        // Compare canonical percent with the stored amount, not the rounded display value.
        guard position != state.amount else { return false }
        send(control.action, position)
        return true
    }

    /// Snaps a pointer position on the track to the nearest stop, like the keyboard and AX paths.
    /// Returns true when the control is a settings slider, so the pointer never falls back to raw writes.
    func dragSettingsSlider(_ control: Command, to x: CGFloat) -> Bool {
        guard settingsSlider(control) != nil else { return false }
        guard let live = controls.first(where: { $0.id == control.id }), let range = settingsSlider(live) else {
            return true
        }
        let track = live.bounds.insetBy(dx: 7, dy: 0)
        let fraction = min(1, max(0, (x - track.minX) / track.width))
        setSettingsSlider(live, range, index: Int32((fraction * CGFloat(range.steps)).rounded()))
        return true
    }
}

extension GalleryView {
    func handleSettingsSliderKey(_ event: NSEvent) -> Bool {
        guard event.modifierFlags.intersection([.command, .control, .option]).isEmpty,
            let slider = scene.focused, let range = scene.settingsSlider(slider)
        else { return false }
        let page = max(1, range.steps / 10)
        let step = event.modifierFlags.contains(.shift) ? page : 1
        let next: Int32
        switch event.keyCode {
        case 123, 125: next = range.index - step
        case 124, 126: next = range.index + step
        case 115: next = 0
        case 119: next = range.steps
        case 116: next = range.index + page
        case 121: next = range.index - page
        default: return false
        }
        scene.setSettingsSlider(slider, range, index: next)
        return true
    }
}
