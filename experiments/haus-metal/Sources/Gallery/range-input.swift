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
        let next = min(range.steps, max(0, index))
        guard next != range.index else { return false }
        send(control.action, (next * 100 + range.steps / 2) / range.steps)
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
