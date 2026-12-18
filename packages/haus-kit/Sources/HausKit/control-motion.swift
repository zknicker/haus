import AppKit
import Metal

#if SWIFT_PACKAGE
    import Display
#endif

struct ControlMarker {
    let style: ControlAppearance
    let range: Range<Int>
}

private struct Tween {
    var from: Float
    var to: Float
    var duration: Float = 0
    var elapsed: Float = 0
    var active: Bool { elapsed < duration }

    init(_ value: Float) { from = value; to = value }

    var value: Float {
        guard active else { return to }
        let t = elapsed / duration
        let eased = t * t * (3 - 2 * t)
        return from + (to - from) * eased
    }

    mutating func move(to next: Float, over seconds: Float) {
        guard to != next else {
            if seconds == 0 { elapsed = duration }
            return
        }
        from = value
        to = next
        elapsed = 0
        duration = seconds
    }
}

private struct Interaction {
    var shade = Tween(0)
    var press = Tween(0)
    var selection: Tween

    var animating: Bool { shade.active || press.active || selection.active }

    mutating func advance(_ seconds: Float) {
        shade.elapsed += seconds
        press.elapsed += seconds
        selection.elapsed += seconds
    }
}

@MainActor final class ControlMotion {
    struct Layer {
        let draw: [Quad]
        let foreground: MTLTexture?
    }

    private var markers: [String: ControlMarker] = [:]
    private var states: [String: Interaction] = [:]
    private var foregrounds: [String: (MTLTexture, CGRect)] = [:]
    private(set) var hidden = IndexSet()
    var animating: Bool { states.values.contains(where: \.animating) }

    func advance(by seconds: Float) {
        for id in states.keys { states[id]?.advance(seconds) }
    }

    func finish() { advance(by: 1) }
    func reset() { states.removeAll(keepingCapacity: true) }

    func contains(_ id: String) -> Bool { markers[id] != nil }

    func update(_ scene: any DisplayScene, contentChanged: Bool, animate: Bool, revealing: Bool, hiddenItems: IndexSet) {
        if contentChanged {
            markers.removeAll(keepingCapacity: true)
            foregrounds.removeAll(keepingCapacity: true)
            let items = scene.items
            for (index, cmd) in items.enumerated() where cmd.type == .controlAppearance && cmd.selected & 2 != 0 {
                if hiddenItems.contains(index) { continue }
                let range = index + 1..<index + 1 + Int(cmd.value)
                guard items.indices.contains(range.upperBound), let style = ControlAppearance(rawValue: cmd.option)
                else { continue }
                let target = items[range.upperBound]
                guard target.type == .target else { continue }
                markers[scene.identifier(target)] = ControlMarker(style: style, range: range)
            }
        }
        var next = [String: Interaction]()
        var hidden = IndexSet()
        for target in scene.controls {
            let id = scene.identifier(target)
            guard target.type == .target, let marker = markers[id], marker.style != .choice else { continue }
            let down = id == scene.pressed
            if marker.style == .pressableFeedback {
                if !revealing && (down || id == scene.hover) { hidden.insert(integersIn: marker.range) }
                continue
            }
            let shade: Float = down && marker.style == .dangerSoft ? 2 : down || id == scene.hover ? 1 : 0
            let selected: Float = marker.style == .toggle && target.selected != 0 ? 1 : 0
            var interaction = states[id] ?? Interaction(selection: Tween(selected))
            interaction.shade.move(to: shade, over: animate ? 0.10 : 0)
            interaction.press.move(to: down && marker.style.layeredButton ? 1 : 0, over: animate ? 0.25 : 0)
            interaction.selection.move(to: selected, over: animate ? 0.30 : 0)
            next[id] = interaction
            if !revealing && (interaction.animating || interaction.shade.value > 0 || interaction.press.value > 0) {
                hidden.insert(integersIn: marker.range)
            }
        }
        states = next
        self.hidden = hidden
    }

    func layer(
        _ id: String, in scene: any DisplayScene, palette: Palette, device: MTLDevice, scale: CGFloat,
        disclosure: Disclosure?
    ) -> Layer? {
        guard let marker = markers[id] else { return nil }
        let focus = id == scene.focusRing
        let active = id == scene.pressed || id == scene.hover
        guard focus || active || hidden.contains(marker.range.lowerBound) else { return nil }
        let command = scene.items[marker.range.lowerBound - 1]
        let box = disclosure?.projected(command.bounds) ?? command.bounds
        guard !box.isEmpty else { return nil }
        let radius = command.radius
        var draw = [Quad]()
        var texture: MTLTexture?
        var ringBox = box
        var ringRadius = radius
        switch marker.style {
        case .pressableFeedback, .choice:
            let opacity: CGFloat = id == scene.pressed ? 0.12 : id == scene.hover ? 0.08 : 0
            if opacity > 0 {
                draw.append(.control(box, radius: radius, color: controlColor(palette[.text], opacity: opacity), curve: command.curve))
            }
            if hidden.contains(marker.range.lowerBound), let foreground = foreground(id, marker: marker,
                    in: scene, device: device, scale: scale) {
                draw.append(.control(foreground.1, kind: -5))
                texture = foreground.0
            }
        default:
            if hidden.contains(marker.range.lowerBound), let state = states[id] {
                if marker.style == .toggle {
                    let thumb = scene.items[marker.range.upperBound - 1]
                    draw = toggle(box, thumb: thumb, radius: radius, state: state, palette: palette)
                } else if let foreground = foreground(id, marker: marker, in: scene, device: device, scale: scale) {
                    let amount: Float = box.height <= 26.3 ? 0.02 : box.height > 32 ? 0.04 : 0.03
                    let zoom = 1 - amount * state.press.value
                    ringBox = box.controlScaled(by: CGFloat(zoom))
                    ringRadius = radius * zoom
                    draw.append(.control(ringBox, radius: ringRadius, color: marker.style.fill(palette, shade: state.shade.value), curve: command.curve))
                    draw.append(.control(foreground.1.controlScaled(by: CGFloat(zoom)), kind: -5))
                    texture = foreground.0
                }
            }
        }
        if focus { draw.append(.focus(ringBox, radius: ringRadius, color: controlColor(palette[.focus]), curve: command.curve)) }
        return Layer(draw: draw, foreground: texture)
    }

    // Hovered controls use layer() above. Idle and disabled actions travel with the
    // composer using the same glyph cache and their declared background.
    func restingButton(at index: Int, in scene: any DisplayScene, palette: Palette, device: MTLDevice, scale: CGFloat) -> Layer? {
        let command = scene.items[index]
        let range = index+1..<index+1+Int(command.value)
        guard !hidden.contains(range.lowerBound), let style = ControlAppearance(rawValue: command.option),
            let ink = Theme.Ink(rawValue: Int(scene.items[range.lowerBound].ink)) else { return nil }
        let marker = ControlMarker(style: style, range: range)
        let id = scene.identifier(scene.items[range.upperBound])
        guard let (texture, frame) = foreground(id, marker: marker, in: scene, device: device, scale: scale) else { return nil }
        if command.selected & 1 != 0 {
            return Layer(draw: [.control(frame, kind: -5)], foreground: texture)
        }
        let background = Quad.control(command.bounds, radius: command.radius, color: controlColor(palette[ink]), curve: command.curve)
        return Layer(draw: [background, .control(frame, kind: -5)], foreground: texture)
    }

    private func foreground(
        _ id: String, marker: ControlMarker, in scene: any DisplayScene, device: MTLDevice, scale: CGFloat
    ) -> (MTLTexture, CGRect)? {
        let index = marker.range.lowerBound - 1
        let command = scene.items[index]
        let box = command.bounds
        if let (texture, local) = foregrounds[id] {
            return (texture, local.offsetBy(dx: box.minX, dy: box.minY))
        }
        let expanded = box.insetBy(dx: -2, dy: -2)
        let rect = expanded.applying(CGAffineTransform(scaleX: scale, y: scale)).integral
        guard rect.width > 0, rect.height > 0 else { return nil }
        let desc = MTLTextureDescriptor.texture2DDescriptor(
            pixelFormat: .rgba8Unorm, width: Int(rect.width), height: Int(rect.height), mipmapped: false)
        desc.storageMode = .shared
        guard let texture = device.makeTexture(descriptor: desc) else { return nil }
        let bounds = rect.applying(CGAffineTransform(scaleX: 1 / scale, y: 1 / scale))
        // Keep the disabled fill and glyph together under Raster's single opacity layer.
        let range = command.selected & 1 != 0 ? index..<marker.range.upperBound : marker.range
        let fill = marker.style.layeredButton && !range.isEmpty && scene.items[range.lowerBound].type == .fill
        let skip = fill ? IndexSet(integer: range.lowerBound) : IndexSet()
        Raster.draw(scene, texture: texture, bounds: bounds, hidden: skip, included: range)
        foregrounds[id] = (texture, bounds.offsetBy(dx: -box.minX, dy: -box.minY))
        return (texture, bounds)
    }

    private func toggle(_ box: CGRect, thumb: Command, radius: Float, state: Interaction, palette: Palette) -> [Quad] {
        let shade = interpolate(controlColor(palette[.raised]), controlColor(palette[.raised], opacity: 0.8),
                                state.shade.value)
        let on = interpolate(controlColor(palette[.text]), controlColor(palette[.switch_hover]), state.shade.value)
        let progress = state.selection.value
        var thumbBox = thumb.bounds
        let inset = state.selection.to == 1 ? box.maxX - thumbBox.maxX : thumbBox.minX - box.minX
        thumbBox.origin.x = box.minX + inset + (box.width - thumbBox.width - 2 * inset) * CGFloat(progress)
        let ink = interpolate(controlColor(palette[.switch_thumb]), controlColor(palette[.base]), progress)
        return [.control(box, radius: radius, color: interpolate(shade, on, progress)),
                .control(thumbBox, radius: thumb.radius, color: ink)]
    }
}
