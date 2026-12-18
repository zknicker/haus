import AppKit

enum ControlAppearance: Int32 {
    case primary, secondary, outline, danger, ghost, dangerSoft, tertiary, pressableFeedback, toggle, choice

    var layeredButton: Bool { rawValue <= Self.tertiary.rawValue }

    @MainActor func fill(_ palette: Palette, shade: Float) -> SIMD4<Float> {
        let clear = SIMD4<Float>.zero
        func color(_ ink: Theme.Ink, opacity: CGFloat = 1) -> SIMD4<Float> {
            controlColor(palette[ink], opacity: opacity)
        }
        let idle: SIMD4<Float>
        let hover: SIMD4<Float>
        switch self {
        case .primary: (idle, hover) = (color(.accent), color(.accent_hover))
        case .secondary, .tertiary: (idle, hover) = (color(.raised), color(.default_hover))
        case .outline: (idle, hover) = (clear, color(.raised, opacity: 0.6))
        case .danger: (idle, hover) = (color(.danger), color(.danger_hover))
        case .ghost: (idle, hover) = (clear, color(.raised))
        case .dangerSoft:
            return shade <= 1
                ? color(.danger_wash) * shade
                : interpolate(color(.danger_wash), color(.danger_wash_hover), shade - 1)
        default: return clear
        }
        return interpolate(idle, hover, min(shade, 1))
    }
}

@MainActor func controlColor(_ color: NSColor, opacity: CGFloat = 1) -> SIMD4<Float> {
    let alpha = Float(color.alphaComponent * opacity)
    return SIMD4(Float(color.redComponent) * alpha, Float(color.greenComponent) * alpha,
                 Float(color.blueComponent) * alpha, alpha)
}

func interpolate(_ from: SIMD4<Float>, _ to: SIMD4<Float>, _ fraction: Float) -> SIMD4<Float> {
    from + (to - from) * fraction
}

extension Quad {
    static func control(
        _ box: CGRect, radius: Float = 0, color: SIMD4<Float> = .zero, kind: Float = -4, curve: Int32 = 0
    ) -> Self {
        Quad(rect: [Float(box.minX), Float(box.minY), Float(box.width), Float(box.height)],
             params: [kind, Float(curve), 0, radius], color: color)
    }

    static func focus(_ box: CGRect, radius: Float, color: SIMD4<Float>, curve: Int32) -> Self {
        control(box.insetBy(dx: -3, dy: -3), radius: radius + 3, color: color, kind: -3, curve: curve)
    }
}

extension CGRect {
    func controlScaled(by zoom: CGFloat) -> Self {
        insetBy(dx: width * (1 - zoom) / 2, dy: height * (1 - zoom) / 2)
    }
}
