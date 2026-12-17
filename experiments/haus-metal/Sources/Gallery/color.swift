import AppKit

extension GalleryState {
    var colorHex: String { String(format: "#%06X", color.rgb) }

    mutating func readHex(_ value: String) -> Bool {
        let digits = value.hasPrefix("#") ? value.dropFirst() : value[...]
        guard digits.count == 6, digits.allSatisfy(\.isHexDigit), let rgb = Int32(digits, radix: 16)
        else { return false }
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
            color.hue += Float(step) / 360
        } else if vertical {
            color.brightness += Float(step) / 100
        } else {
            color.saturation += Float(step) / 100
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
