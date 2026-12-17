import AppKit

extension GalleryState {
    var colorHex: String { Self.hexColor(color.rgb) }

    static func hexColor(_ rgb: Int32) -> String { String(format: "#%06X", rgb) }

    static func acceptsHexDraft(_ text: String) -> Bool {
        let digits = text.hasPrefix("#") ? text.dropFirst() : text[...]
        return digits.count <= 6 && digits.allSatisfy { $0.isASCII && $0.isHexDigit }
    }

    static func parseHex(_ value: String) -> Int32? {
        let digits = value.hasPrefix("#") ? value.dropFirst() : value[...]
        guard [3, 4, 6].contains(digits.count), acceptsHexDraft(value) else { return nil }
        let rgb = digits.count <= 4
            ? digits.prefix(3).map { String(repeating: $0, count: 2) }.joined()
            : String(digits.prefix(6))
        return Int32(rgb, radix: 16)
    }

    mutating func readHex(_ value: String) -> Bool {
        guard let rgb = Self.parseHex(value) else { return false }
        guard color.rgb != rgb else { return true }
        color.rgb = rgb
        let sample = NSColor(
            srgbRed: CGFloat(rgb >> 16) / 255, green: CGFloat(rgb >> 8 & 255) / 255,
            blue: CGFloat(rgb & 255) / 255, alpha: 1)
        if sample.saturationComponent > 0 { color.hue = Float(sample.hueComponent) }
        if sample.brightnessComponent > 0 { color.saturation = Float(sample.saturationComponent) }
        color.brightness = Float(sample.brightnessComponent)
        return true
    }

    mutating func pick(_ control: Command, at point: CGPoint) {
        let b = control.bounds
        let x = Float((point.x - b.minX) / b.width)
        if control.action == .hue {
            color.hue = x
        } else {
            color.saturation = x
            color.brightness = Float((b.maxY - point.y) / b.height)
        }
        updateRGB()
    }

    mutating func nudge(_ channel: Action, by step: Int32, vertical: Bool) {
        if channel == .hue {
            color.hue = ((color.hue * 360).rounded() + Float(step)) / 360
        } else if vertical {
            color.brightness = ((color.brightness * 100).rounded() + Float(step)) / 100
        } else {
            color.saturation = ((color.saturation * 100).rounded() + Float(step)) / 100
        }
        updateRGB()
    }

    private mutating func updateRGB() {
        color.hue = min(1, max(0, color.hue))
        color.saturation = min(1, max(0, color.saturation))
        color.brightness = min(1, max(0, color.brightness))
        let sample = NSColor(
            hue: CGFloat(color.hue), saturation: CGFloat(color.saturation),
            brightness: CGFloat(color.brightness), alpha: 1)
        func channel(_ value: CGFloat) -> Int32 { Int32((value * 255).rounded()) }
        color.rgb =
            channel(sample.redComponent) << 16 | channel(sample.greenComponent) << 8 | channel(sample.blueComponent)
    }
}

extension Scene {
    var colorPresets: [Command] { controls.filter { $0.action == .tint } }

    var colorPresetEntry: String? {
        let presets = colorPresets
        return (presets.first { $0.id == focus } ?? presets.first { $0.selected != 0 } ?? presets.first)?.id
    }
}

extension GalleryView {
    func commitHex(_ editor: KitEditor) {
        guard !editor.hasMarkedText() else { return }
        let text = editor.string.isEmpty ? scene.hex(scene.state.variant) : editor.string
        if let rgb = GalleryState.parseHex(text) {
            let hex = GalleryState.hexColor(rgb)
            if hex != scene.draft { scene.edit(hex) }
        }
        editor.replaceContent(scene.state.colorHex)
    }

    func handleHexKey(_ event: NSEvent, in editor: KitEditor) -> Bool {
        guard event.modifierFlags.intersection([.command, .control, .option, .shift]).isEmpty else {
            return false
        }
        let current = GalleryState.parseHex(editor.string) ?? scene.state.color.rgb
        let next: Int32
        switch event.keyCode {
        case 121, 125: next = max(0, current - 1)
        case 116, 126: next = min(0xFFFFFF, current + 1)
        case 115: next = 0
        case 119: next = 0xFFFFFF
        default: return false
        }
        scene.edit(GalleryState.hexColor(next))
        editor.replaceContent(scene.state.colorHex)
        return true
    }

    func handleColorAction(_ item: Command) -> Bool {
        guard item.action == .tint else { return false }
        scene.send(item)
        focus(scene.controls.first { $0.id == item.id })
        return true
    }

    func handleColorKey(_ event: NSEvent) -> Bool {
        guard let item = scene.focused,
            event.modifierFlags.intersection([.command, .control, .option]).isEmpty
        else { return false }
        if item.action == .tint { return moveColorPreset(from: item, key: event.keyCode) }
        guard item.action == .saturation || item.action == .hue else { return false }
        let hue = item.action == .hue
        let page: Int32 = hue ? 15 : 10
        let step: Int32 = event.modifierFlags.contains(.shift) ? page : 1
        let amount: Int32
        let vertical: Bool
        switch event.keyCode {
        case 123: (amount, vertical) = (-step, false)
        case 124: (amount, vertical) = (step, false)
        case 125: (amount, vertical) = (-step, true)
        case 126: (amount, vertical) = (step, true)
        case 115: (amount, vertical) = (hue ? -360 : -page, false)
        case 119: (amount, vertical) = (hue ? 360 : page, false)
        case 116: (amount, vertical) = (page, true)
        case 121: (amount, vertical) = (-page, true)
        default: return false
        }
        scene.adjust(item, by: amount, vertical: vertical)
        return true
    }

    func colorPresetAccessibility(in window: NSWindow) -> NSAccessibilityElement? {
        let options = scene.colorPresets
        guard let first = options.first else { return nil }
        let bounds = options.dropFirst().reduce(first.bounds) { $0.union($1.bounds) }
        let group = NSAccessibilityElement()
        group.setAccessibilityRole(.radioGroup)
        group.setAccessibilityLabel("Color presets")
        group.setAccessibilityFrame(window.convertToScreen(convert(bounds, to: nil)))
        group.setAccessibilityParent(self)
        return group
    }

    private func moveColorPreset(from item: Command, key: UInt16) -> Bool {
        let options = scene.colorPresets
        guard let index = options.firstIndex(where: { $0.id == item.id }), let first = options.first else { return false }
        let columns = options.prefix { $0.bounds.minY == first.bounds.minY }.count
        let next: Int
        switch key {
        case 115: next = 0
        case 119: next = options.count - 1
        case 123: next = index - 1
        case 124: next = index + 1
        case 125: next = index + columns
        case 126: next = index - columns
        default: return false
        }
        if options.indices.contains(next) { focus(options[next]) }
        return true
    }
}
