import AppKit

extension Scene {
    var tint: NSColor? {
        let digits = draft.hasPrefix("#") ? draft.dropFirst() : draft[...]
        guard digits.count == 6, digits.allSatisfy(\.isHexDigit), let value = UInt32(digits, radix: 16) else {
            return nil
        }
        return NSColor(
            srgbRed: CGFloat(value >> 16) / 255, green: CGFloat(value >> 8 & 255) / 255,
            blue: CGFloat(value & 255) / 255, alpha: 1)
    }
}

extension GalleryView {
    func alignColor() {
        guard let command = scene.controls.first(where: { $0.action == .color }) else {
            if colorWell.isActive { colorWell.deactivate() }
            colorWell.isHidden = true
            return
        }
        colorWell.frame = command.bounds
        colorWell.isHidden = false
        colorWell.setAccessibilityLabel(command.title)
        if let color = scene.tint, colorWell.color != color { colorWell.color = color }
    }

    @objc func pickedColor() {
        guard let color = colorWell.color.usingColorSpace(.sRGB) else { return }
        let components = [color.redComponent, color.greenComponent, color.blueComponent]
        scene.edit(
            "#" + components.map { String(format: "%02X", Int((max(0, min(1, $0)) * 255).rounded())) }.joined())
    }
}
